"""POST /donations: save the post, let the agent structure and match it, save the result."""

import base64
import json
import logging
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import boto3

from donation_agent import run_agent
from matching import parse_fallback, rank_shelters, simple_reason

logger = logging.getLogger()
logger.setLevel(logging.INFO)

IST = timezone(timedelta(hours=5, minutes=30))
MAX_TEXT = 500
# API Gateway gives up at 30s; leave room for the fallback and the save.
AGENT_TIMEOUT_SECONDS = 20

dynamodb = boto3.resource("dynamodb")
donations = dynamodb.Table(os.environ["DONATIONS_TABLE"])
shelters_table = dynamodb.Table(os.environ["SHELTERS_TABLE"])


def load_shelters():
    # shortcut: one Scan page (1 MB), add a city index once there are thousands of shelters
    return shelters_table.scan()["Items"]


def parse(text, shelters, now):
    pool = ThreadPoolExecutor(max_workers=1)
    try:
        parsed = pool.submit(run_agent, text, load_shelters, now).result(timeout=AGENT_TIMEOUT_SECONDS)
        return parsed, "agent"
    except Exception:  # any agent failure must still leave the donor with a match
        logger.exception("Agent failed, using fallback parser")
        return parse_fallback(text, shelters, now), "fallback"
    finally:
        pool.shutdown(wait=False, cancel_futures=True)


def choose_shelter(parsed, shelters):
    """Accept the agent's pick only if it is a real candidate for the location."""
    ranked = rank_shelters(shelters, parsed["city"], parsed["area"])
    if not ranked:
        return None, ""
    picked = next((s for s in ranked if s["id"] == parsed.get("shelter_id")), None)
    if picked and parsed.get("reason"):
        return picked, parsed["reason"]
    return ranked[0], simple_reason(ranked[0], parsed["area"])


def respond(status, body):
    return {"statusCode": status, "headers": {"content-type": "application/json"}, "body": json.dumps(body, default=int)}


def handler(event, _context):
    try:
        raw = event.get("body") or ""
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode()
        text = json.loads(raw)["text"].strip()
    except (ValueError, KeyError, TypeError, AttributeError):
        return respond(400, {"message": "Send JSON with a text field."})
    if not text:
        return respond(400, {"message": "Tell us what you'd like to donate."})
    if len(text) > MAX_TEXT:
        return respond(400, {"message": f"Keep your message under {MAX_TEXT} characters."})

    now = datetime.now(IST)
    donation = {"id": str(uuid.uuid4()), "text": text, "status": "Posted", "created_at": now.isoformat(timespec="seconds")}
    donations.put_item(Item=donation)

    shelters = load_shelters()
    parsed, parsed_by = parse(text, shelters, now)

    problem = None
    if not parsed["items"]:
        problem = "We couldn't find any items in that. Try something like “10 blankets in Sector 62, Noida”."
    elif not parsed["city"] and not rank_shelters(shelters, "", parsed["area"]):
        problem = "Which city are you in? Add your area and city so we can find a drop point."
    if problem:
        donations.delete_item(Key={"id": donation["id"]})
        return respond(422, {"message": problem})

    shelter, reason = choose_shelter(parsed, shelters)
    donation |= {k: parsed[k] for k in ("items", "city", "area", "availability")}
    donation["parsed_by"] = parsed_by
    if shelter:
        donation |= {"status": "Matched", "shelter": shelter, "reason": reason}
        donation["city"] = donation["city"] or shelter["city"]
    donations.put_item(Item=donation)
    return respond(201, donation)
