import importlib.util
import json
import sys
import time
from datetime import datetime
from pathlib import Path

import boto3
import pytest
from moto import mock_aws

ROOT = Path(__file__).parents[2]
sys.path[:0] = [str(ROOT / "backend/create_donation"), str(ROOT / "scripts")]

from matching import parse_fallback, rank_shelters  # noqa: E402
from seed_shelters import seed  # noqa: E402

SHELTERS = json.loads((ROOT / "scripts/shelters.json").read_text(encoding="utf-8"))
NOW = datetime(2026, 12, 20, 18, 0)
EXAMPLE = "I have 10 blankets and 5 jackets in Sector 62 Noida, free after 6pm today"


def load(folder):
    spec = importlib.util.spec_from_file_location(folder, ROOT / "backend" / folder / "app.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def apps(monkeypatch):
    for key, value in {
        "AWS_DEFAULT_REGION": "ap-south-1", "AWS_ACCESS_KEY_ID": "x", "AWS_SECRET_ACCESS_KEY": "x",
        "DONATIONS_TABLE": "donations", "SHELTERS_TABLE": "shelters", "BEDROCK_MODEL_ID": "test-model",
    }.items():
        monkeypatch.setenv(key, value)
    with mock_aws():
        for name in ("donations", "shelters"):
            boto3.client("dynamodb").create_table(
                TableName=name, BillingMode="PAY_PER_REQUEST",
                AttributeDefinitions=[{"AttributeName": "id", "AttributeType": "S"}],
                KeySchema=[{"AttributeName": "id", "KeyType": "HASH"}],
            )
        seed("shelters")
        yield load("create_donation"), load("donations_api")


def bedrock_replies(monkeypatch, *tool_calls):
    """Answer Bedrock Converse calls with scripted tool calls, keeping the real Strands loop."""
    from strands.models import BedrockModel
    requests, replies = [], iter(tool_calls)
    original = BedrockModel.__init__

    def converse(**request):
        requests.append(json.loads(json.dumps(request, default=str)))
        name, args = next(replies)
        return {
            "output": {"message": {"role": "assistant", "content": [{"toolUse": {"toolUseId": f"t{len(requests)}", "name": name, "input": args}}]}},
            "stopReason": "tool_use",
            "usage": {"inputTokens": 1, "outputTokens": 1, "totalTokens": 2}, "metrics": {"latencyMs": 1},
        }

    def init(self, **kwargs):
        original(self, **kwargs)
        self.client.converse = converse

    monkeypatch.setattr(BedrockModel, "__init__", init)
    return requests


def call(module, route, body=None, id=None, query=None):
    result = module.handler({
        "routeKey": route, "body": json.dumps(body), "pathParameters": {"id": id}, "queryStringParameters": query,
    }, None)
    return result["statusCode"], json.loads(result["body"])


def agent_output(**overrides):
    return ("Donation", {
        "items": [{"name": "blankets", "quantity": 10}, {"name": "jackets", "quantity": 5}], "city": "Noida",
        "area": "Sector 62", "availability": "Today (20 Dec) after 6 PM", "shelter_id": "noi-01",
        "reason": "It is in your sector.", **overrides,
    })


def break_agent(monkeypatch, create, delay=0):
    def broken(*_):
        time.sleep(delay)
        raise RuntimeError("Bedrock down")
    monkeypatch.setattr(create, "run_agent", broken)


def test_agent_to_delivered(apps, monkeypatch):
    create, api = apps
    requests = bedrock_replies(monkeypatch, ("find_nearest_shelters", {"city": "Noida", "area": "Sector 62"}), agent_output())
    status, donation = call(create, "POST /donations", {"text": EXAMPLE})
    assert (status, donation["status"], donation["parsed_by"]) == (201, "Matched", "agent")
    assert donation["shelter"]["id"] == "noi-01" and donation["reason"] == "It is in your sector."
    assert len(requests) == 2 and "Saanjh Winter Shelter" in json.dumps(requests[1]["messages"])

    route = "PATCH /donations/{id}"
    assert call(api, route, {"status": "Delivered"}, donation["id"])[0] == 409
    assert call(api, route, {"status": "In transit"}, donation["id"])[0] == 200
    assert call(api, route, {"status": "In transit"}, donation["id"])[0] == 409
    assert call(api, "GET /stats")[1]["blankets_delivered"] == 0
    assert call(api, route, {"status": "Delivered"}, donation["id"])[1]["status"] == "Delivered"
    assert call(api, "GET /stats")[1] == {"blankets_delivered": 10, "donations_matched": 1, "shelters_served": 1}
    assert len(call(api, "GET /donations", query={"status": "Delivered"})[1]) == 1
    assert call(api, "GET /donations", query={"status": "Matched"})[1] == []


def test_invented_shelter_is_replaced(apps, monkeypatch):
    bedrock_replies(monkeypatch, agent_output(shelter_id="made-up"))
    donation = call(apps[0], "POST /donations", {"text": EXAMPLE})[1]
    assert (donation["parsed_by"], donation["shelter"]["id"]) == ("agent", "noi-01")
    assert donation["reason"] != "It is in your sector."


@pytest.mark.parametrize("delay", [0, 0.5])
def test_agent_failure_or_timeout_uses_fallback(apps, monkeypatch, delay):
    create, _ = apps
    monkeypatch.setattr(create, "AGENT_TIMEOUT_SECONDS", 0.1)
    break_agent(monkeypatch, create, delay)
    status, donation = call(create, "POST /donations", {"text": EXAMPLE})
    assert (status, donation["status"], donation["parsed_by"]) == (201, "Matched", "fallback")
    assert donation["shelter"]["id"] == "noi-01"


def test_unusable_posts(apps, monkeypatch):
    create, api = apps
    break_agent(monkeypatch, create)
    for text, expected in [("", 400), ("x" * 501, 400), ("hello there", 422), ("5 blankets", 422), ("5 blankets in Sector 16", 422)]:
        assert call(create, "POST /donations", {"text": text})[0] == expected
    assert call(api, "GET /donations")[1] == []
    status, donation = call(create, "POST /donations", {"text": "5 blankets in Mumbai"})
    assert status == 201 and donation["status"] == "Posted" and "shelter" not in donation
    assert call(api, "PATCH /donations/{id}", {"status": "In transit"}, "missing")[0] == 404
    assert call(api, "PATCH /donations/{id}", {"status": "Posted"}, donation["id"])[0] == 400


@pytest.mark.parametrize("text, items, city, area, availability", [
    (EXAMPLE, {"blankets": 10, "jackets": 5}, "Noida", "Sector 62", "Today (20 Dec) after 6 PM"),
    ("Mere paas 15 kambal hain Charbagh Lucknow mein, kal subah", {"blankets": 15}, "Lucknow", "Charbagh", "Tomorrow (21 Dec) morning"),
    ("Sector 29 Gurgaon, twenty old woollen sweaters and two dozen food packets", {"sweaters": 20, "food packets": 24}, "Gurugram", "Sector 29", "Not specified"),
    ("I do have blankets, Greater Noida", {"blankets": 1}, "Greater Noida", "", "Not specified"),
])
def test_fallback_parser(text, items, city, area, availability):
    parsed = parse_fallback(text, SHELTERS, NOW)
    assert {i["name"]: i["quantity"] for i in parsed["items"]} == items
    assert (parsed["city"], parsed["area"], parsed["availability"]) == (city, area, availability)


@pytest.mark.parametrize("city, area, expected", [
    ("Noida", "Sector 6", "noi-01"), ("Noida", "Sector 15", "noi-02"), ("New Delhi", "Lajpat Nagar", "del-02"),
    ("Ghaziabad", "Indirapuram", "noi-01"), ("Faridabad", "Sector 15", None), ("", "Sector 16", None), ("", "Charbagh", "lko-01"),
])
def test_ranking(city, area, expected):
    ranked = rank_shelters(SHELTERS, city, area)
    assert (ranked[0]["id"] if ranked else None) == expected
