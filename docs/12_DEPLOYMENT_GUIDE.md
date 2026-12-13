# 12 — Deployment Guide

Written in advance of Phase 6, and revised on 2026-11-19 once the files existed. The three markers below mean what they say: **[written]** is in the repo and reviewed but has never run; **[verified]** has run and the output was read; **[planned]** does not exist yet. Docker is not installed on the owner's machine (OQ-3), so the image is **[written]** and CI is what proves it (D-028).

## Environments

| Environment | Where | Purpose | Data | Model |
| --- | --- | --- | --- | --- |
| Local dev | the laptop | build and train | real `Leads.csv` in `data/raw/` | trained locally by `make train` |
| CI | GitHub Actions runner | lint, test, build, gate | 200-row fixture; the real CSV only on `main` | fixture model; a real one on `main` |
| Demo | **not deployed (D-041)** — the written target was Google Cloud Run, Mumbai `asia-south1` | a reviewer runs it locally from the README; CI proves the container serves on a clean Linux runner | none — the image carries no dataset | baked into the image at build time |

There is no staging environment, and that is deliberate: the deployable is a stateless container with an immutable model, so "staging" would differ from production only by URL. The capstone, which writes to real systems, gets one.

## Configuration

Every setting is an environment variable with a documented default in `.env.example`. Nothing environment-specific is hardcoded.

| Variable | Local | CI | Demo |
| --- | --- | --- | --- |
| `LEADSCORE_DATA_RAW` | `data/raw/Leads.csv` | fixture path | unset — no training in the demo |
| `LEADSCORE_MODEL_PATH` | `models/model.joblib` | fixture model | baked image path |
| `LEADSCORE_DB_PATH` | `data/predictions.db` | tmp | a mounted volume, or ephemeral — see below |
| `LEADSCORE_API_BASE_URL` | `http://localhost:8000` | — | the internal service URL |
| `LEADSCORE_MAX_BATCH` | 1000 | 1000 | 1000, possibly lower if abused |
| `LEADSCORE_API_KEY` | empty | empty | set only if the demo is abused |
| `LEADSCORE_LOG_LEVEL` | `INFO` | `WARNING` | `INFO` |
| `MLFLOW_TRACKING_URI` | `sqlite:///mlflow.db` | `sqlite:///mlflow.db` | unset — no tracking in the demo |
| `KAGGLE_API_TOKEN` | `~/.kaggle/access_token` | **GitHub secret** | unset — the demo never trains |

**Secrets rule:** the Kaggle token is the only real secret, and it exists in exactly two places — the owner's machine (`.env.local`, git-ignored) and GitHub Actions secrets. Never in the image, never in a log, never in a doc. Full rules in doc 09.

## Build

One image, two entrypoints — the API and the dashboard are the same code and the same dependencies, so one build serves both and they cannot drift apart.

**[written]** `Dockerfile` — multi-stage, in the repo, never built locally. It meets these requirements by construction, and CI is what confirms they hold:

- multi-stage: a build stage installs from the lockfile, the final stage copies only the virtualenv, `src/`, `dashboard/` and `models/`
- pinned base image **by digest**, not a floating tag
- runs as a **non-root** user
- no compilers or build tools in the final layer
- `models/model.joblib` and `model_card.json` copied in at build time, so the image is self-contained and its version is fixed
- `HEALTHCHECK` hitting `/health`
- target: image < 1.5 GB (NFR-5); LightGBM, SHAP and matplotlib are the weight — no notebook dependencies in the image

**[written]** `docker-compose.yml`: one service from the one image (`api` on 8000), with the prediction database on a named volume so a restart does not discard what was scored, and a `HEALTHCHECK` that polls `/health`. It described two services, the second being a Streamlit dashboard, until 2026-12-13.

**`docker/entrypoint.sh` takes one mode, `api`, and honours `$PORT` first.** It used to take `api`, `dashboard` or `both`, because the image once carried Streamlit as well (D-038). An unrecognised mode now exits 2 with a message rather than being ignored. `$PORT` precedence is the Cloud Run contract and is checked in CI, which starts the image with `PORT=8080` injected and polls `8080` - and it is verified locally too: with `PORT=8090` and `LEADSCORE_API_PORT=8000` both set, the API answers on 8090.

## Local run — the supported path

Since D-041 this is not the fallback, it is the deliverable. Two processes, two terminals.

```bash
# first time
cp .env.example .env.local      # then fill in nothing - the defaults are right locally
make install                    # dependency install
# download Leads.csv to data/raw/ (steps in data/raw/README.md)
make train                      # writes models/model.joblib + models/model_card.json

# terminal 1 - the API
make serve                      # http://localhost:8000/docs

# terminal 2 - the browser front end
cd web && npm install && npm run dev   # http://localhost:3000
```

The front end is a separate Node app and a client of the API over HTTP, which is why it is
not in `docker-compose.yml` and not in the image. If the API is not up it shows a
"service not responding" screen with a retry button rather than a traceback.

With Docker, `docker compose up` serves the API alone on 8000; run the front end with npm
beside it. Docker is not installed on the owner's machine (OQ-3), so CI is what proves the
image (D-028). This section told the reader to open a Streamlit dashboard on port 8501 until
2026-12-13, nine days after `dashboard/` was deleted.

## CI/CD

**[written]** `.github/workflows/ci.yml` — in the repo, never executed; the first push is what makes it real. Two jobs:

- **`check`, every push and pull request, no secrets:** install from `requirements.lock` → `scripts/doctor.py` → `ruff` → `pytest` (synthetic fixture only, no dataset needed) → train a throwaway fixture model so the image has one → `docker build` → start the container, poll `/health`, **score a lead through it**, and warn if the image exceeds the 1.5 GB target (NFR-5)
- **`model`, pushes to `main` only:** download the dataset with `KAGGLE_API_TOKEN` → `scripts/check_data.py` → `python -m leadscore.train`, which opens the test set once and runs the quality gate → `publish_results.py --drift`: the retrained numbers against the published ones with a documented tolerance, and the test-set fingerprint held to an exact match → upload the model, its card and report 04 as artifacts for 30 days, on `always()` so the card survives the run where something disagreed

  **Not `--check`.** This line listed both, one sentence apart, and the two contradict: `--check` compares the README block byte-for-byte including a date-stamped `model_version`, so a run that retrains today can never match a README committed yesterday. That is exactly how CI run #3 failed while saying nothing about the model (D-033). `--check` is the right tool locally, before a commit; `--drift` is the right tool in CI, after a retrain. The job runs `--drift` only — verified against the workflow, which has one `publish_results` step.

**The owner must add that one secret** — `KAGGLE_API_TOKEN` (Settings → Secrets and variables → Actions). It was two, `KAGGLE_USERNAME` and `KAGGLE_KEY`, until Kaggle replaced them with a single `KGAT_...` token in 2026 (D-030); this sentence still said "those two secrets" until 2026-12-14. **It is still unset**, so the `model` job ends red on every push to `main` while `check` and `web` stay green. That is deliberate: skipping silently would make a green tick mean less than it appears to (OQ-10).

Deployment stays **manual** in P1. A push that passes CI does not ship a model; a human looks at the gate's numbers and the reliability curve and then deploys. Automatic model promotion needs monitoring that P1 does not have, and pretending otherwise would be the kind of shortcut the roadmap exists to avoid.

## Deploying the demo

**[not done, and that is the decision — D-041, 2026-12-13.]** P1 ships as a repository that
runs locally. Every host that will run this container wants a card on file, and the project's
constraint was zero cost. The steps below are complete and were written to be followed; what
is missing is a billing account, not an instruction.

Everything that makes a deploy possible is in place and tested: the image builds and serves on
a clean Linux runner on every push, it honours an injected `PORT`, `.gcloudignore` uploads
`models/` while excluding the dataset, and `LEADSCORE_CORS_ORIGINS` is the one setting a
deploy has to change. Pointing it at a host is an afternoon, whenever a card exists.

**[planned]** **Google Cloud Run**, built by Cloud Build so no local Docker is needed. Full step-by-step in `deploy/cloudrun/DEPLOY.md`. Hugging Face Spaces was the plan until 2026-11-19, when its Docker SDK turned out to need a PRO subscription (D-029); that guide is kept and marked superseded.

The shape of it: `gcloud builds submit` uploads the source and builds the image on Google's machines → the image lands in Artifact Registry → `gcloud run deploy` creates an **immutable revision** → traffic moves to it. A rollback is `update-traffic` back to the previous revision, and because the model is inside the image, rolling back the revision rolls back the model.

**One trap, closed in the repo:** without a `.gcloudignore`, gcloud falls back to `.gitignore` — which excludes `models/` on purpose. The build would succeed and the container would die at startup. `.gcloudignore` uploads `models/` while still excluding the dataset, the prediction log, `.venv` and every secret.

Outline of the old Spaces path, kept for reference:

1. verify the free tier's current CPU, RAM and sleep policy — limits change, so they are checked at deploy time rather than trusted from memory
2. create a Space, SDK = Docker
3. push the repo; the Space builds the Dockerfile
4. expose the **dashboard** as the public surface, with the API internal to the container
5. set any non-default env var in the Space's settings, secrets in its secret store
6. confirm `/health` returns the expected `model_version`
7. record the URL in the README

Fallback: Render Web Service from the same Dockerfile — one build command, one port. The image is portable on purpose, so the host is replaceable.

**Expected limits, to be verified not assumed:** a free tier sleeps when idle, so the first request after a sleep is slow; the README says so beside the demo link rather than letting a reviewer think the model is slow.

## State and the prediction log in production

The container is stateless apart from the SQLite file. Two options, and the choice is deliberate:

- **Ephemeral** (default for a public demo): the log resets on restart. Acceptable — the demo's log is not evidence of anything, and there is nothing to lose.
- **Persistent volume**: needed only if live accuracy from demo traffic is ever reported. If that is wanted, it comes with the retention window from OQ-7.

Either way the model is never mutable at runtime; `models/` is read-only in the container.

## Rollback

1. redeploy the previous image tag — the model is inside it, so rolling back the image rolls back the model
2. confirm `/health` reports the expected older `model_version`
3. record what happened and why in doc 14

No migration, no data to unwind, no coordination between instances. That property is the reason the training and serving lanes are split by a file.

## Monitoring, honestly

P1 has no tracing stack — Langfuse arrives in P3 with the first LLM project. What exists:

- `/health` for liveness, used by the host and by CI
- per-request latency and model version in the prediction log (NFR-1 measured from real traffic)
- `/feedback` making live accuracy computable once outcomes exist
- the host's own logs and uptime view

What is missing and known: no alerting, no error aggregation, no dashboard of drift. For a public demo of a scoring pipeline that is the right amount; the capstone adds a cost dashboard and an error-rate alert, where real traffic justifies them.

## Release checklist

- [ ] `scripts/doctor.py` exits 0 on the deploy machine
- [ ] `requirements.lock` matches the environment CI built from
- [ ] CI green on `main`, quality gate passed, numbers recorded in doc 14
- [ ] `model_card.json` metrics filled from a real run, no `null`s
- [ ] README results table matches the card
- [ ] image builds, runs as non-root, `/health` returns the expected version
- [ ] the image's **runtime libraries** are present, not just its Python packages — LightGBM needs `libgomp1` on Debian, and a missing one of these builds cleanly and fails at import (D-032). CI's `Imports work inside the image` step is what checks this
- [ ] ~~demo URL live; cold-start caveat noted beside the link~~ — dropped with D-041. In its
      place: **the quickstart in the README works from a cold clone**, and CI's container
      steps are green on the commit being released
- [ ] no dataset, model, DB or secret in git history (T-702)
- [ ] docs 01–14 reconciled with what shipped (T-703)
- [ ] roadmap statuses honest — nothing marked `Done (verified)` that was not run
