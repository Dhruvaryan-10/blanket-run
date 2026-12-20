"""Run the real Lambda handlers on http://localhost:8000 with an in-memory DynamoDB.

Uses real Bedrock if AWS credentials are configured, otherwise the fallback parser.
"""

import importlib.util
import os
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

import boto3
from moto.server import ThreadedMotoServer

from seed_shelters import seed

BACKEND = Path(__file__).parent.parent / "backend"
ROUTES = {}

os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
os.environ.setdefault("AWS_REGION", os.environ["AWS_DEFAULT_REGION"])
os.environ.setdefault("BEDROCK_MODEL_ID", "global.amazon.nova-2-lite-v1:0")
os.environ.update(DONATIONS_TABLE="donations", SHELTERS_TABLE="shelters", AWS_ENDPOINT_URL_DYNAMODB="http://127.0.0.1:8001")
if boto3.Session().get_credentials() is None:
    print("No AWS credentials found: donations will use the fallback parser, not Bedrock.")
    os.environ.update(AWS_ACCESS_KEY_ID="local", AWS_SECRET_ACCESS_KEY="local")


def load(folder):
    sys.path.insert(0, str(BACKEND / folder))
    spec = importlib.util.spec_from_file_location(folder, BACKEND / folder / "app.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.handler


class Handler(BaseHTTPRequestHandler):
    def serve(self):
        url = urlsplit(self.path)
        match = re.fullmatch(r"/donations/([^/]+)", url.path)
        route = f"{self.command} {'/donations/{id}' if match else url.path}"
        body = self.rfile.read(int(self.headers.get("content-length") or 0)).decode()
        if route not in ROUTES:
            return self.reply(404, '{"message":"Not Found"}')
        result = ROUTES[route]({
            "routeKey": route,
            "body": body,
            "pathParameters": {"id": match.group(1)} if match else {},
            "queryStringParameters": dict(parse_qsl(url.query)),
        }, None)
        self.reply(result["statusCode"], result["body"])

    def reply(self, status, body=""):
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("access-control-allow-origin", "*")
        self.send_header("access-control-allow-methods", "GET,POST,PATCH,OPTIONS")
        self.send_header("access-control-allow-headers", "content-type")
        self.end_headers()
        self.wfile.write(body.encode())

    def do_OPTIONS(self):
        self.reply(204)

    do_GET = do_POST = do_PATCH = serve


if __name__ == "__main__":
    ThreadedMotoServer(ip_address="127.0.0.1", port=8001, verbose=False).start()
    for name in ("donations", "shelters"):
        boto3.client("dynamodb").create_table(
            TableName=name, BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[{"AttributeName": "id", "AttributeType": "S"}],
            KeySchema=[{"AttributeName": "id", "KeyType": "HASH"}],
        )
    seed("shelters")
    create, api = load("create_donation"), load("donations_api")
    ROUTES.update({"POST /donations": create, "GET /donations": api, "PATCH /donations/{id}": api, "GET /stats": api})
    print("API on http://localhost:8000 (data is lost when you stop it)", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
