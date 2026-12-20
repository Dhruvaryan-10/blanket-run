"""GET /donations, PATCH /donations/{id}, GET /stats."""

import base64
import json
import os

import boto3
from boto3.dynamodb.conditions import Attr
from botocore.exceptions import ClientError

STATUSES = ["Posted", "Matched", "In transit", "Delivered"]
# New status -> the status a donation must be in first.
REQUIRED_STATUS = {"In transit": "Matched", "Delivered": "In transit"}

table = boto3.resource("dynamodb").Table(os.environ["DONATIONS_TABLE"])


def scan_all(**kwargs):
    # shortcut: full table Scan, add a status index and stored counters past ~10k donations
    page = table.scan(**kwargs)
    items = page["Items"]
    while "LastEvaluatedKey" in page:
        page = table.scan(ExclusiveStartKey=page["LastEvaluatedKey"], **kwargs)
        items += page["Items"]
    return items


def respond(status, body):
    return {"statusCode": status, "headers": {"content-type": "application/json"}, "body": json.dumps(body, default=int)}


def list_donations(event):
    status = (event.get("queryStringParameters") or {}).get("status")
    if status and status not in STATUSES:
        return respond(400, {"message": f"Status must be one of: {', '.join(STATUSES)}."})
    items = scan_all(FilterExpression=Attr("status").eq(status)) if status else scan_all()
    return respond(200, sorted(items, key=lambda d: d["created_at"], reverse=True))


def update_status(event):
    try:
        raw = event.get("body") or ""
        if event.get("isBase64Encoded"):
            raw = base64.b64decode(raw).decode()
        new = json.loads(raw)["status"]
        required = REQUIRED_STATUS[new]
    except (ValueError, KeyError, TypeError):
        return respond(400, {"message": "Status must be In transit or Delivered."})

    key = {"id": event["pathParameters"]["id"]}
    try:
        # The condition stops two volunteers accepting the same pickup.
        result = table.update_item(
            Key=key,
            UpdateExpression="SET #s = :new",
            ConditionExpression="#s = :required",
            ExpressionAttributeNames={"#s": "status"},
            ExpressionAttributeValues={":new": new, ":required": required},
            ReturnValues="ALL_NEW",
        )
    except ClientError as error:
        if error.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        current = table.get_item(Key=key).get("Item")
        if not current:
            return respond(404, {"message": "That donation no longer exists."})
        return respond(409, {"message": f"Someone already updated this donation. It is now {current['status']}."})
    return respond(200, result["Attributes"])


def stats(_event):
    items = scan_all()
    delivered = [d for d in items if d["status"] == "Delivered"]
    return respond(200, {
        "blankets_delivered": sum(i["quantity"] for d in delivered for i in d["items"] if "blanket" in i["name"].lower()),
        "donations_matched": sum(d["status"] != "Posted" for d in items),
        "shelters_served": len({d["shelter"]["id"] for d in delivered}),
    })


ROUTES = {"GET /donations": list_donations, "PATCH /donations/{id}": update_status, "GET /stats": stats}


def handler(event, _context):
    return ROUTES[event["routeKey"]](event)
