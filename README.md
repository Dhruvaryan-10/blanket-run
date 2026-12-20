# Blanket Run

**Winter relief, matched.** Tell us what you can spare in your own words. An AI agent turns it into a structured donation and matches it to a nearby shelter, and a volunteer delivers it.

Built for AWS Winter Hacks (WeMakeDevs).

- Live demo: https://main.d1e9gt9asuvufo.amplifyapp.com
- Video: _add your demo video link_

> **Status at submission:** the app is fully deployed on AWS, but AWS has not yet enabled Amazon Bedrock on our new account. Every model returns "Operation not allowed". The Strands agent is deployed and is called for each donation. When Bedrock refuses, the built-in fallback parser handles the message, and the result page says so. The agent path is covered by tests that use simulated Bedrock replies. It has not yet run against a live model.

## The problem

Cold exposure killed **3,639 people in India between 2019 and 2023** ([NHRC, citing NCRB data](https://nhrc.nic.in/media/press-release/nhrc,-india-urges-19-states-and-4-ut-administrations-to-take-preventive-measures-to-protect-homeless-and-vulnerable-people-from-cold-waves-during-the-winter)). Meanwhile, many homes have spare blankets and jackets, and no easy way to find out who needs them.

## The solution

1. **A donor writes a message**, in English or Hinglish: "I have 10 blankets and 5 jackets in Sector 62 Noida, free after 6pm today".
2. **A Strands agent reads it.** It extracts the items, area, city and availability, calls a tool to look up shelters, picks one and explains why in a sentence.
3. **A volunteer accepts the pickup** and marks it delivered.
4. **The home page counters update** from the same data.

## Screenshots

| Landing | Shelter match | Volunteer board |
| --- | --- | --- |
| ![Landing page](docs/landing.png) | ![A donation matched to a shelter](docs/match.png) | ![Volunteer board](docs/volunteer.png) |

## Architecture

```mermaid
flowchart LR
    U[Donor or volunteer] --> A[AWS Amplify Hosting<br/>React + Vite]
    A --> G[Amazon API Gateway<br/>HTTP API]
    G -->|POST /donations| C[Lambda: create donation<br/>Strands agent]
    G -->|GET /donations, PATCH /donations/id, GET /stats| L[Lambda: donations API]
    C <-->|Converse| B[Amazon Bedrock<br/>Nova 2 Lite]
    C -->|find_nearest_shelters tool| S[(DynamoDB<br/>Shelters)]
    C --> D[(DynamoDB<br/>Donations)]
    L --> D
```

A donation moves through `Posted → Matched → In transit → Delivered`. It is saved as Posted before the AI runs. If there is no drop point in the donor's city, it stays Posted.

### How the agent works

- **Tool use:** `find_nearest_shelters(city, area)` is a Strands `@tool` that reads shelters from DynamoDB and ranks them by area.
- **Structured output:** the agent returns a Pydantic model, so the API never parses free text from the model.
- **Guardrail:** the code accepts the agent's shelter only if it is a real candidate for that location. An invented one is replaced with the top-ranked shelter.
- **Fallback:** if Bedrock fails or takes more than 20 seconds, a rule-based parser handles the message. Each donation records which path was used in `parsed_by`, and the result page says so.

"Nearest" means the same area, then areas the shelter covers, then the same city. The app does not calculate distances.

## Why AWS

| Service | Why we chose it |
| --- | --- |
| **Strands Agents** | Tool calling and Pydantic output in about 70 lines, with Bedrock as the default provider. |
| **Amazon Bedrock** (Nova 2 Lite) | Reads Hinglish as well as English. There are no model keys to manage because access is through IAM. The model ID is a deploy parameter. |
| **AWS Lambda** | Cold waves come in bursts. It scales up with them and costs nothing while idle. |
| **Amazon API Gateway** (HTTP API) | Routing, CORS and throttling without code. Throttling also caps Bedrock spend on a public endpoint. |
| **Amazon DynamoDB** | On-demand capacity, and conditional writes that stop two volunteers accepting the same pickup. |
| **AWS Amplify Hosting** | Serves the React app over HTTPS from a CDN. |
| **AWS SAM** | The whole backend is one template, deployed with one command. |

**Least privilege:** each Lambda has its own role. Only the create function can call `bedrock:InvokeModel`, and only on the configured model. Each role lists just the DynamoDB actions it uses.

## Project structure

```
backend/
  template.yaml          SAM template
  create_donation/       POST /donations: agent, matching, fallback parser
  donations_api/         GET /donations, PATCH /donations/{id}, GET /stats
  tests/
frontend/                React + Vite + TypeScript + Tailwind
scripts/
  seed_shelters.py       loads 10 demo shelters
  deploy_frontend.py     builds and publishes to Amplify
  dev_server.py          runs everything locally without deploying
```

## Run it locally

You need Python 3.12, Node 22 or later, and [uv](https://docs.astral.sh/uv/). Commands are for PowerShell, from the repo root.

```powershell
uv venv --seed --python 3.12 .venv
.venv\Scripts\Activate.ps1
uv pip install -r backend/requirements-dev.txt
python scripts/dev_server.py
```

In a second terminal:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173. DynamoDB is simulated in memory. Bedrock is real if you have AWS credentials configured. Otherwise the fallback parser is used.

Run the tests with `python -m pytest backend/tests`.

## Deploy

You also need the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) (run `aws configure`) and the [SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html). Keep the virtual environment active so SAM finds Python 3.12.

**1. Backend**

```powershell
uv pip install --python-platform x86_64-manylinux_2_28 --python-version 3.12 --only-binary :all: --target backend/deps_layer/python -r backend/deps_layer.txt
cd backend
sam build
sam deploy --guided
cd ..
```

The first command downloads Linux builds of the dependencies into a Lambda layer, which works from Windows, macOS or Linux. In the guided prompts, accept the defaults, but answer **y** each time it says a function "has no authentication".

**2. Shelters**

```powershell
python scripts/seed_shelters.py
```

**3. Frontend**

```powershell
python scripts/deploy_frontend.py
```

It prints the live URL. Both scripts default to the `blanket-run` stack in `ap-south-1`. Pass `--region` (and `--table` or `--stack`) if you chose something else.

To deploy from GitHub instead, connect the repo in the Amplify console and set two environment variables: `VITE_API_URL` (the `ApiUrl` output) and `AMPLIFY_MONOREPO_APP_ROOT` (`frontend`). The build settings are in `amplify.yml`. Add the rewrite rule from `scripts/deploy_frontend.py` under Rewrites and redirects.

**4. Check that Bedrock is answering**

Post a donation. The result page should say "Read and matched by our AI agent". If it mentions the backup matcher, Bedrock is not answering. New AWS accounts can be blocked from Bedrock until AWS Support enables it. To see the error:

```powershell
sam logs --stack-name blanket-run --region ap-south-1 --name CreateDonationFunction
```

**Remove everything:** run `sam delete --stack-name blanket-run --region ap-south-1`, then delete the `blanket-run` app in the Amplify console.

## API

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/donations` | `{"text": "..."}` | The saved, matched donation |
| GET | `/donations?status=Matched` | | Donations, newest first |
| PATCH | `/donations/{id}` | `{"status": "In transit"}` | The updated donation |
| GET | `/stats` | | The three impact counters |

## Demo flow

See [DEMO.md](DEMO.md) for the video script and sample messages.

## Known limits

- There is no sign-in, so anyone with the link can post or update a donation. Posts are public.
- The shelters are fictional, in real areas of Delhi, Noida, Gurugram, Lucknow and Chandigarh.
- Lists and counters scan the whole table, which is fine for a demo but not for a large one.

## Future scope

- Amazon Cognito sign-in for volunteers and shelters, with private contact details for pickups
- Real shelter data from city authorities and NGOs, with live needs and capacity
- Amazon Location Service for real distances and pickup routes
- WhatsApp and voice donations, with more Indian languages
- Amazon SNS alerts to volunteers when IMD issues a cold wave warning
