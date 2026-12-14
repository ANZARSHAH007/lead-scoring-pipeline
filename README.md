# Lead Scoring Pipeline

[![CI](https://github.com/ANZARSHAH007/lead-scoring-pipeline/actions/workflows/ci.yml/badge.svg)](https://github.com/ANZARSHAH007/lead-scoring-pipeline/actions/workflows/ci.yml)

Scores a sales lead 0–100 the moment it arrives, and says why in three plain-English reasons, so a sales team calls the most likely converters first.

**One constraint shaped every decision here: zero cost.** No paid API, no hosted LLM, no
managed service, no pre-trained weights, no vendor key of any kind. The model is a LightGBM
classifier trained from scratch on a laptop CPU, the explanations are SHAP read off that same
model, and every number below came out of a run anyone can reproduce with the quickstart. Where
the constraint cost something — the hosted demo — this README says so rather than hiding it.

**Status: complete, 2026-12-13.** Data contract, leakage audit, training, calibration, evaluation, explanations, the scoring API, a Next.js front end, the Docker image and CI. `ruff` clean, **264 Python tests + 58 front-end tests passing**. Every push builds the image, starts the container, scores a lead through it and checks the front end; every push to `main` also retrains on the real dataset and runs the quality gate — the badge above is that pipeline.

**It runs locally, and that is the deliverable.** There is no public demo URL: a hosted demo needs a billing account, and this project is deliberately free of paid services end to end (D-041). The quickstart below brings the whole thing up in five minutes, and the model card page serves every number from a real training run. Progress by task: [docs/11](docs/11_DEVELOPMENT_ROADMAP.md).

This is project P1 of a seven-project AI-engineering portfolio. The deliverable is an **AI pipeline** — data contract, training, evaluation, calibration, explanation, serving and a retraining loop — not an end-user application. The front end in `web/` exists only to demonstrate the pipeline — it holds no model and computes no score, and the pipeline is unchanged by its existence.

## The headline number

<!-- headline:start -->
> If sales calls only the top 20% of scored leads, they reach **44.1%** of all conversions.

Measured once on 1,848 held-out leads the model never saw (fingerprint `7300eedd45aa72f5`), by model version `20261214-6ae06cc8`. Quality gate: **passed**.
<!-- headline:end -->

**Capture@20%** is the headline metric, and every other metric supports it. The block above is generated from `models/model_card.json` by `scripts/publish_results.py`, so the README and the card cannot disagree.

## What it does

| Piece | What it produces |
| --- | --- |
| Training pipeline | one command → a versioned model, its metrics and a model card |
| Evaluation + quality gate | ROC-AUC, PR-AUC, Brier, Capture@20%; blocks a worse model from shipping |
| Scoring API (FastAPI) | `/score`, `/score/batch` → score, grade A/B/C, 3 SHAP reasons |
| Prediction log (SQLite) | every score stored, with `/feedback` for real outcomes |
| Front end (Next.js) | rank an uploaded CSV, try one lead, read the model card |

## Results

Generated from the model card. Every row is one pass over the same 1,848 held-out leads; full detail in [reports/04_evaluation.md](reports/04_evaluation.md).

<!-- results:start -->
| Model | ROC-AUC | PR-AUC | Brier | Capture@20% |
| --- | ---: | ---: | ---: | ---: |
| Random baseline | 0.500 | 0.385 | 0.250 | 20.2% |
| One-rule (time on site) | 0.646 | 0.569 | 0.241 | 35.3% |
| Logistic regression | 0.850 | 0.777 | 0.152 | 42.6% |
| **LightGBM (tuned, no calibrator needed)** | 0.865 | 0.805 | 0.142 | 44.1% |
| LightGBM + sales columns *(leakage, not shippable)* | 0.984 | 0.977 | 0.043 | 51.5% |
<!-- results:end -->

The last row is deliberate: it shows how much accuracy comes from columns that only exist *after* sales has already called the lead. See [docs/02_PRODUCT_REQUIREMENTS.md](docs/02_PRODUCT_REQUIREMENTS.md).

## Live demo

<!-- demo:start -->
**There is no hosted demo, on purpose.** Every host that runs a 1.2 GB container with a
LightGBM model and SHAP inside it wants a card on file: Hugging Face made its Docker SDK
PRO-only in July 2026 (D-029), and Cloud Run needs a billing account even inside the free
tier. The constraint on this project was zero cost, so the demo is the repository
(D-041).

**What that costs a reviewer: five minutes.** The quickstart below is the demo, and it is
checked by CI on every push — the container is built, started and scored through on a clean
Linux runner, so "it runs on a machine that is not the author's" is a tested claim rather
than a hope.

**What it does not cost:** anything about the pipeline. The deploy path is written and
complete ([deploy/cloudrun/DEPLOY.md](deploy/cloudrun/DEPLOY.md)), the image honours the
`PORT` variable Cloud Run injects (checked in CI), and nothing about the code assumes
localhost. Pointing it at a host is a billing decision, not an engineering one.
<!-- demo:end -->

## How it fits together

Two lanes, separated by a file. Training writes `model.joblib` and `model_card.json`; serving
reads them and never fits anything. That separation is why a retrain cannot break the API at
runtime, and why the API's grade cut-offs change when the model changes rather than when
somebody edits serving code.

```mermaid
flowchart LR
    subgraph T["Training lane — offline, one command"]
        direction TB
        T1[("data/raw/Leads.csv<br/>git-ignored")] --> T2["schema.py<br/>pandera contract"]
        T2 --> T3["features.py<br/>ColumnTransformer"]
        T3 --> T4["train.py<br/>split · CV · Optuna"]
        T4 --> T5["evaluate.py<br/>calibration · grades<br/>test set opened ONCE"]
        T5 -->|"gate passes"| T6[("models/<br/>model.joblib<br/>model_card.json")]
        T5 -->|"gate fails"| T7["nothing is written<br/>exit 1"]
        T4 -.->|"params, metrics"| T8[("MLflow<br/>sqlite")]
    end

    subgraph S["Serving lane — online, loads once"]
        direction TB
        T6 --> S1["api/main.py<br/>FastAPI"]
        S1 --> S2["explain.py<br/>SHAP → 3 reasons"]
        S1 --> S3[("api/store.py<br/>prediction log")]
        S4["web/<br/>Next.js, 3 routes"] -->|"HTTP + CORS"| S1
        S5["any client"] -->|"HTTP"| S1
    end

    S3 -.->|"/feedback outcomes<br/>become training rows"| T1
```

Full module map in [docs/05_TECHNICAL_ARCHITECTURE.md](docs/05_TECHNICAL_ARCHITECTURE.md).

## What is not here

Stated plainly, because a reviewer will look for these:

- **No demo URL** — a decision, not a gap (D-041). The deploy is written, the image takes an
  injected `PORT`, and CI proves the container serves; what is missing is a billing account,
  which this project chose not to need.
- **No demo GIF** — it was specified to record the deployed demo. With no deploy, the
  quickstart and the model card page are the demo instead.
- **The Docker build is unverified locally.** Docker is not installed on the author's
  machine, so the image is proved by CI, which builds it and polls `/health` inside the
  running container on every push. Marked `Done (untested)` in the roadmap until the author
  runs it by hand.
- **No authentication, no CRM write-back, no model management over HTTP.** Each belongs to a
  later project in the roadmap; adding them here would be scope nobody asked for.

## Quickstart

Python 3.11 or newer for the pipeline and the API. **Node 20 or newer and npm** for the browser front end in `web/` (step 7). Nothing else is required.

```bash
# 1. environment
python -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"     # Windows
# .venv/bin/python -m pip install -e ".[dev]"       # macOS / Linux

# 2. check it works — doctor first: it names an environment fault in two seconds
.venv/Scripts/python scripts/doctor.py
.venv/Scripts/ruff check src tests scripts
.venv/Scripts/python -m pytest

# 3. data — not in this repo, see docs/06_DATABASE_DESIGN.md for why
#    download the X Education lead dataset from Kaggle into data/raw/Leads.csv
#    steps: data/raw/README.md

# 4. train (writes models/model.joblib + models/model_card.json)   [from Phase 3]
.venv/Scripts/python -m leadscore.train

# 5. serve the API                                                  [from Phase 5]
.venv/Scripts/python -m uvicorn leadscore.api.main:app --port 8000
#    interactive docs  http://localhost:8000/docs

# 6. serve the front end, in a SECOND terminal                      [from Phase 6]
#    the API from step 5 must still be running: the front end is a client of it
cd web && npm install && npm run dev
#    front end  http://localhost:3000

# 7. or both at once, in containers                                 [from Phase 6]
docker compose up
#    API       http://localhost:8000/docs
#    (the front end is a separate Node app; see web/README.md)
```

Steps 5 and 6 are two terminals, not two commands in one. The front end talks to the API over
HTTP and shows a plain "service not responding" screen if it is not up, which is deliberate —
it is a demo surface for the pipeline, not a second copy of it.

### Scoring a lead

The API serves whatever model `models/model.joblib` holds, and reads its grade cut-offs from
the model card, so the numbers below move when the model does rather than when someone edits
serving code.

```bash
curl -X POST http://localhost:8000/score \
  -H "content-type: application/json" \
  -d '{
    "prospect_id": "demo-1",
    "lead_origin": "Lead Add Form",
    "lead_source": "Reference",
    "total_time_spent_on_website": 1532,
    "total_visits": 5,
    "current_occupation": "Working Professional"
  }'
```

```json
{
  "prospect_id": "demo-1",
  "score": 87,
  "probability": 0.8702195317425178,
  "grade": "A",
  "reasons": [
    {"feature": "total_time_spent_on_website", "direction": "up", "text": "Spent a long time on the website"},
    {"feature": "current_occupation", "direction": "up", "text": "Is working or self-employed, which converts well"},
    {"feature": "lead_origin", "direction": "up", "text": "Arrived through a channel that converts well"}
  ],
  "model_version": "20261209-6ae06cc8",
  "scored_at": "2026-12-09T09:25:31.607953Z"
}
```

That is a real response, re-run against model `20261209-6ae06cc8` on 2026-12-13 and pasted
unedited.

For contrast, send the three required fields and nothing else — `prospect_id`, `lead_origin`
and `total_time_spent_on_website: 0` — and the score depends almost entirely on where the lead
came from: `Lead Add Form` scores **31, grade B**, while `Landing Page Submission` scores
**4, grade C** and `Lead Import` scores **3**. All four were run against the same model. That
28-point spread on one field is the model saying something a sales team already suspects: a
lead that filled in a form on purpose is worth more than one that arrived in a bulk import,
and it is worth more *before* anyone has spoken to them. This README claimed a flat
"31, grade B" for any bare lead until 2026-12-13, which was true of exactly one of the four.

The request accepts only the 13
columns known when a lead arrives — send `last_activity` and you get a `422`, because that
column is filled in *after* sales has made contact and the model is not allowed to see it.
Full contract in [docs/07_API_DOCUMENTATION.md](docs/07_API_DOCUMENTATION.md).

`uv` works too, with no change to this repo: `uv sync` in place of step 1.

`requirements.lock` pins the exact resolution this project was built and tested against. `pyproject.toml` states what the project *needs*; the lockfile states what actually worked. Install from the lockfile when you want the tested environment rather than the newest one — a floating dependency is how MLflow retired a storage backend under this project mid-phase (docs/14, D-019).

### If you have `make`

Each target is one command; `make help` lists them. `make` is not installed on the author's machine, so the raw equivalents above are the tested path:

| Target | Raw command |
| --- | --- |
| `make venv` | `python -m venv .venv` |
| `make install` | `.venv/Scripts/python -m pip install -e ".[dev]"` |
| `make doctor` | `.venv/Scripts/python scripts/doctor.py` |
| `make lint` | `.venv/Scripts/ruff check src tests scripts` |
| `make smoke` | `.venv/Scripts/python -m pytest tests/test_smoke.py -v` |
| `make lock` | `.venv/Scripts/python scripts/lock.py` |
| `make test` | `.venv/Scripts/python -m pytest` |
| `make train` | `.venv/Scripts/python -m leadscore.train` |
| `make publish` | `.venv/Scripts/python scripts/publish_results.py` |
| `make serve` | `.venv/Scripts/python -m uvicorn leadscore.api.main:app --port 8000` |

## Documentation

Read these before changing anything. They are the project's source of truth.

| Doc | Contents |
| --- | --- |
| [01_PROJECT_OVERVIEW](docs/01_PROJECT_OVERVIEW.md) | problem, purpose, users, objectives |
| [02_PRODUCT_REQUIREMENTS](docs/02_PRODUCT_REQUIREMENTS.md) | functional + non-functional requirements, acceptance criteria |
| [03_FEATURE_BREAKDOWN](docs/03_FEATURE_BREAKDOWN.md) | every pipeline stage, its inputs, outputs and dependencies |
| [04_USER_FLOWS](docs/04_USER_FLOWS.md) | pipeline flows and the three front-end journeys |
| [05_TECHNICAL_ARCHITECTURE](docs/05_TECHNICAL_ARCHITECTURE.md) | stack, modules, data flow, diagrams |
| [06_DATABASE_DESIGN](docs/06_DATABASE_DESIGN.md) | raw data contract, prediction log DDL, model registry |
| [07_API_DOCUMENTATION](docs/07_API_DOCUMENTATION.md) | endpoints, schemas, validation, errors |
| [08_UI_UX_DESIGN_SYSTEM](docs/08_UI_UX_DESIGN_SYSTEM.md) | design tokens, components, charts, accessibility |
| [09_SECURITY_AND_PERMISSIONS](docs/09_SECURITY_AND_PERMISSIONS.md) | secrets, input trust, PII, rate limits |
| [10_TESTING_STRATEGY](docs/10_TESTING_STRATEGY.md) | test layers, the model quality gate, edge cases |
| [11_DEVELOPMENT_ROADMAP](docs/11_DEVELOPMENT_ROADMAP.md) | phases, task IDs, acceptance criteria, status |
| [12_DEPLOYMENT_GUIDE](docs/12_DEPLOYMENT_GUIDE.md) | environments, config, CI, hosting |
| [13_ASSUMPTIONS_AND_OPEN_QUESTIONS](docs/13_ASSUMPTIONS_AND_OPEN_QUESTIONS.md) | what is confirmed, assumed, and still open |
| [14_CHANGELOG_AND_DECISIONS](docs/14_CHANGELOG_AND_DECISIONS.md) | architectural decisions and their reasons |

Design rules live in [design-system/lead-scoring-pipeline/MASTER.md](design-system/lead-scoring-pipeline/MASTER.md).

Working rules for AI coding sessions live in [CLAUDE.md](CLAUDE.md).

## Licence and data

Code: **MIT** — see [LICENSE](LICENSE). The X Education lead dataset is third-party; it is downloaded by the user, never redistributed in this repo.
