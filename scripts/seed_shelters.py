"""Load the fictional demo shelters into DynamoDB. Safe to run again: it overwrites by id."""

import argparse
import json
from pathlib import Path

import boto3


def seed(table_name, region=None):
    shelters = json.loads((Path(__file__).parent / "shelters.json").read_text(encoding="utf-8"))
    with boto3.resource("dynamodb", region_name=region).Table(table_name).batch_writer() as batch:
        for shelter in shelters:
            batch.put_item(Item=shelter)
    return len(shelters)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--table", default="blanket-run-shelters")
    parser.add_argument("--region", default="ap-south-1")
    args = parser.parse_args()
    print(f"Seeded {seed(args.table, args.region)} shelters into {args.table}")
