"""Build the frontend against the deployed API and publish it to AWS Amplify Hosting.

Run it again to ship an update: it reuses the same Amplify app and URL.
"""

import argparse
import io
import os
import subprocess
import time
import urllib.request
import zipfile
from pathlib import Path

import boto3

FRONTEND = Path(__file__).parent.parent / "frontend"
BRANCH = "main"
# Serve index.html for app routes such as /donate (from the Amplify Hosting docs).
SPA_RULE = {
    "source": r"</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>",
    "target": "/index.html",
    "status": "200",
}


def api_url(session, stack):
    outputs = session.client("cloudformation").describe_stacks(StackName=stack)["Stacks"][0]["Outputs"]
    return next(o["OutputValue"] for o in outputs if o["OutputKey"] == "ApiUrl")


def build(url):
    env = {**os.environ, "VITE_API_URL": url}
    npm = "npm.cmd" if os.name == "nt" else "npm"
    subprocess.run([npm, "ci"], cwd=FRONTEND, check=True)
    subprocess.run([npm, "run", "build"], cwd=FRONTEND, env=env, check=True)


def zip_dist():
    buffer = io.BytesIO()
    dist = FRONTEND / "dist"
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in dist.rglob("*"):
            if file.is_file():
                archive.write(file, file.relative_to(dist).as_posix())
    return buffer.getvalue()


def publish(amplify, name, bundle):
    apps = [a for page in amplify.get_paginator("list_apps").paginate() for a in page["apps"]]
    app = next((a for a in apps if a["name"] == name), None)
    if not app:
        app = amplify.create_app(name=name, platform="WEB", customRules=[SPA_RULE])["app"]
        amplify.create_branch(appId=app["appId"], branchName=BRANCH, stage="PRODUCTION")

    deployment = amplify.create_deployment(appId=app["appId"], branchName=BRANCH)
    upload = urllib.request.Request(
        deployment["zipUploadUrl"], data=bundle, method="PUT", headers={"Content-Type": "application/zip"}
    )
    urllib.request.urlopen(upload, timeout=120).close()
    job = {"appId": app["appId"], "branchName": BRANCH, "jobId": deployment["jobId"]}
    amplify.start_deployment(**job)

    for _ in range(60):
        status = amplify.get_job(**job)["job"]["summary"]["status"]
        if status == "SUCCEED":
            return f"https://{BRANCH}.{app['defaultDomain']}"
        if status in ("FAILED", "CANCELLED"):
            break
        time.sleep(5)
    raise SystemExit(f"Amplify deployment ended as {status}. Check the Amplify console for app {name}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--stack", default="blanket-run")
    parser.add_argument("--region", default="ap-south-1")
    args = parser.parse_args()
    session = boto3.Session(region_name=args.region)
    url = api_url(session, args.stack)
    print(f"Building for {url}")
    build(url)
    print("Live at", publish(session.client("amplify"), args.stack, zip_dist()))
