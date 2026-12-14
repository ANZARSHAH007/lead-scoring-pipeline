# 11 — Development Roadmap

Eight phases over ten working sessions, **2026-11-13 → 2026-11-29**.

> **Closing note, 2026-12-13.** Every date below has passed and the project is closed.
> Phases 0–6 are built and verified. **T-604 is dropped on purpose (D-041)** — P1 ships as a
> repository that runs locally, because a hosted demo needs a billing account and this project
> was built to cost nothing. **T-605 closed with it**, the demo GIF included, since the GIF
> was specified to record a deploy that will not happen. **T-704** is unblocked and ready to
> post. Two things remain open and both belong to the owner: **T-701** (one friend runs the
> repo from the README) and the **`KAGGLE_API_TOKEN`** repository secret, without which the
> `model` job on `main` ends red while the `check` and `web` jobs stay green. The windows are
> left as written because they were the commitment; the slippage is on the record rather than
> papered over by moving them.

**Capacity update, 2026-11-13: mid-term exams are finished and the owner is free until finals.** Sessions were planned at 1.5–2 h; budget 3–4 h instead, which means two sessions can land in one sitting and the windows below can compress by roughly a week. **Finals start 2027-01-01**, so the free window is 2026-11-13 → roughly 2026-12-20, leaving the last week-and-a-half of December for revision. Both P1 (due 2026-11-29) and P2 (due 2026-12-20) fit inside it, but P2 has no slack against finals prep — bank it early. The dates stay as written because they are the commitment; finishing early is the upside. The extra hours go into the work that is already planned — a fuller leakage audit (T-203), the error analysis (T-406), and the README — not into new scope. Phases 2–4 happen in notebooks; 5–6 turn them into a product. Every session ends at a commit.

Status values: `Not started` · `In progress` · `Blocked` · `Done (verified)`. A task becomes `Done (verified)` only when its acceptance criterion has actually been run — not when the code merely exists.

## Phase overview

| Phase | Session | Window | Goal | Exit condition |
| --- | --- | --- | --- | --- |
| 0 Planning | — | 2026-11-13 | docs + structure, no code | owner has read docs 01–14 and approved |
| 1 Foundation | 1 | ~~2026-11-14~~ **done 2026-11-13** | repo runs, config exists, tests execute | met: ruff clean, 32 tests passing |
| 2 Data + leakage | 2–3 | 2026-11-15/17 | the data is understood and the column decisions are recorded | leakage audit notebook complete, schema enforced |
| 3 Baselines + model | 4–5 | 2026-11-18/20 | a challenger beats three baselines | MLflow shows all four, LightGBM wins on CV |
| 4 Calibrate, grade, explain | 6–7 | 2026-11-21/23 | trustworthy scores with reasons | Capture@20% measured once on the test set |
| 5 Serving | 8–9 | 2026-11-24/26 | the pipeline is an API | `/score` returns score, grade, reasons; log writes |
| 6 Package + demo | 10 | 2026-11-27/28 | anyone can run it, anyone can see it | compose up works, CI green, public URL live |
| 7 Hardening | buffer | 2026-11-29 | the repo survives a stranger | a friend runs it from the README unaided |

## Tasks

Dependencies use task IDs. Priority: **P0** = P1 fails without it, **P1** = planned, **P2** = cut first.

### Phase 1 — Foundation (Session 1)

| ID | Task | Feature | Depends | Pri | Expected outcome | Acceptance criterion | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-101 | Decide and install the toolchain (uv or pip+venv; Docker; gh) | — | — | P0 | approved tool list, installed | `uv --version` or `python -m venv` both documented and working | **Done (verified)** — pip + venv; nothing installed machine-wide |
| T-102 | `pyproject.toml` with pinned deps, ruff and pytest config | M1 | T-101 | P0 | one install command sets up the project | fresh env installs with no manual step | **Done (verified)** |
| T-103 | `src/leadscore/config.py` — paths, seed, thresholds, feature lists | M1 | T-102 | P0 | no magic numbers anywhere else | `test_config.py` asserts defaults and env override | **Done (verified)** — 32 tests |
| T-104 | `Makefile` targets: `install train serve test lint docker` | — | T-102 | P1 | one entry point per action | every target runs or explains why it cannot | **Done (untested)** — `make` is not installed on this machine; the README lists each target's raw command, and CI runs on Linux |
| T-105 | `tests/` scaffold + first real test | — | T-103 | P0 | the suite exists and runs | `make test` exits 0 with ≥ 1 passing test | **Done (verified)** — ruff clean, 32 passed |
| T-106 | `git init`, first commit, push to the public repo | — | T-102 | P0 | history starts clean | remote shows the commit; no data/model/secret in it | **Done (verified)** — the public repo exists at `ANZARSHAH007/lead-scoring-pipeline` and `git ls-remote` shows `refs/heads/main` at the same commit as local `HEAD`. T-702 swept all 13 commits for data, models and secrets and found none. This row read **In progress — remote not created yet** until 2026-12-09, long after OQ-11 was closed and the CI badge was pointing at the remote |
| T-107 | Download `Leads.csv` to `data/raw/` and confirm 9,240 × 37 and 38.54% positive | M2 | T-106 | P0 | the real data is on disk, untracked | shape and target rate printed and matching | **Done (verified)** 2026-11-13 — 9,240 x 37, conversion 0.3854, drift 0.0000, all 37 config columns present, 12/12 checks pass |
| T-108 | `scripts/doctor.py` — a two-second preflight: Python, editable install, imports, lockfile, settings, MLflow store, dataset, write targets | — | T-103 | P0 | environment faults are named up front, not discovered mid-run | a broken install, a missing package or a retired MLflow store each produce one named line and exit 1 | **Done (verified)** 2026-11-17 — 10 checks, exit 0 with 2 warnings on this machine |
| T-109 | `src/leadscore/fixtures.py` + `tests/test_smoke.py` — the whole chain on 300 synthetic rows, no real data | M1 | T-305 | P0 | CI and tests can run the real pipeline without the dataset | the fixture satisfies the contract; the chain validates, splits, cross-validates, tracks and reports in a temp dir | **Done (verified)** 2026-11-17 — fixture 37 cols, 15 tests, chain green in ~10 s |
| T-110 | `plotting.metric_axis` — the honest-axis rule enforced in code | — | T-305 | P1 | a truncated metric axis cannot hide the baseline | the axis helper raises when the chance line falls outside the limits | **Done (verified)** 2026-11-17 — 8 tests; report 03's chart now goes through it |
| T-111 | `requirements.lock` — pin the resolution that actually works | — | T-102 | P0 | a second machine and CI install what this machine ran | 111 packages pinned; `mlflow>=3.1` floor and `sqlalchemy>=2.0,<2.1` in pyproject, so neither a 2.x file store nor a 2.1 deprecation can come back | **Done (verified)** 2026-11-18 — strict warning filter needs no exceptions |
| T-113 | `scripts/lock.py` — regenerate `requirements.lock` so it installs on Linux as well as Windows | — | T-111 | P0 | CI can install what this machine ran | the lockfile carries the environment markers `pip freeze` drops, and a Windows-only pin cannot reach CI | **Done (verified)** 2026-11-20 — written after CI run #1 died in 16 s on a `pywin32` pin with no Linux wheel (D-031); the script restores markers and CI checks portability before installing. Had no row in this table until 2026-12-09 |
| T-112 | `config.resolve()` — every output path configured, relative to the project root | M1 | T-103 | P1 | no module derives an output path from `__file__` | reports and figures land in the same place from any working directory; an absolute override passes through | **Done (verified)** 2026-11-18 — `train.py`, `eda.py`, `leakage_audit.py` all routed through it; both reports regenerate byte-identical |

### Phase 2 — Data contract and leakage audit (Sessions 2–3)

| ID | Task | Feature | Depends | Pri | Expected outcome | Acceptance criterion | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-201 | `scripts/eda.py` → `reports/01_eda.md` — missingness, near-constant columns, numeric profile, conversion by origin and source | M2 | T-107 | P0 | the data is understood, 4 charts saved | **Done (verified)** 2026-11-13 — report + 4 figures generated; 3 findings changed the plan |
| T-202 | `src/leadscore/schema.py` — pandera contract | M2 | T-201 | P0 | bad data fails loudly | three corruption tests produce three distinct errors | **Done (verified)** — 20 schema tests; the real file validates clean |
| T-203 | `notebooks/02_leakage_audit.ipynb` — a yes/no decision per column, with reason | M2 | T-201 | **P0** | the audit record doc 02 promises | every one of the 37 columns is classified | **Done (verified)** — `reports/02` carries the full decision record; `classify()` raises if any column is unclassified |
| T-204 | Quantify the leakage gap: logistic regression with vs without sales columns | M2 | T-203 | P0 | the number the README's last row reports | both ROC-AUCs reported in `reports/02` | **Done (verified)** — 0.866 shipping vs 0.982 with leakage, **+0.117**. MLflow deferred to Phase 3 (T-303) where it is introduced; the numbers here come from `cross_val_score` with the config seed |
| T-205 | Freeze the feature sets in config | M1 | T-203 | P0 | `shipping` (13), `with_activity`, `audit_with_leakage` | **Done (verified)** — `test_config` asserts the shipping set is 13 columns and contains no banned, flag or activity column |

### Phase 3 — Baselines and challenger (Sessions 4–5)

| ID | Task | Feature | Depends | Pri | Expected outcome | Acceptance criterion | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-301 | `features.py` — ColumnTransformer, rare-level grouping, unknown-safe one-hot | M3 | T-205 | P0 | identical preprocessing both lanes | an unseen category scores without error | **Done (verified)** — 16 feature tests, including unseen categories, all-null rows and a joblib round trip |
| T-302 | Single stratified 80/20 split, seeded, in `train.py` | M4 | T-301 | P0 | one split for the whole project | split is reproducible across runs | **Done (verified)** — 7,392 train / 1,848 test; a test spies on `cross_val_score` and asserts no held-out index reaches it |
| T-303 | Three baselines with 5-fold CV, logged to MLflow | M4 | T-302 | P0 | the bar to beat | MLflow lists random, one-rule, logistic regression | **Done (verified)** — 0.5000 / 0.6517 / 0.8679 CV ROC-AUC, tracked in `sqlite:///mlflow.db` |
| T-304 | LightGBM + Optuna (budget from config) | M4 | T-303 | P1 | the challenger | CV ROC-AUC beats logistic regression | **Done (verified)** — 0.8825 ± 0.0045 tuned, vs 0.8679. Untuned it was 0.8718, inside the noise; tuning earned the margin |
| T-305 | Pick the winner on CV only; test set still untouched | M4 | T-304 | P0 | an honest selection | the run log states the test set was not read | **Done (verified)** — selection ran on CV only; `evaluate.py` opens the test set in Phase 4 |

### Phase 4 — Calibration, grades, explanations (Sessions 6–7)

| ID | Task | Feature | Depends | Pri | Expected outcome | Acceptance criterion | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-401 | Reliability curve + Brier; calibrate if off-diagonal | M5 | T-305 | P0 | a score that means a probability | curve plotted; Brier recorded before and after | **Done (verified)** 2026-11-18 — out-of-fold Brier: raw 0.13119, sigmoid 0.13145, isotonic 0.13195. **No calibrator won**, so none was applied (D-020); the reliability curve is in report 04 |
| T-402 | Grade cut-offs A/B/C from validation data → model card | M5 | T-401 | P0 | bands nobody hardcodes | `/model-info` later serves these exact numbers | **Done (verified)** 2026-11-18 — A from score 76, B from 26, set on out-of-fold validation scores and stored in the card, never hardcoded |
| T-403 | `evaluate.py` — ROC-AUC, PR-AUC, Brier, Capture@20%, decile lift | M5 | T-401 | P0 | the published metrics | all four computed on the single test-set pass | **Done (verified)** 2026-11-18 — one pass over 1,848 held-out rows for all five models; the card records `test_set_openings: 1` and a fingerprint of the row ids |
| T-404 | Quality gate function + thresholds written into config | M5 | T-403 | P0 | a worse model cannot ship | a deliberately crippled model is rejected | **Done (verified)** 2026-11-18 — 5 checks, all passed; a label-shuffled model is rejected in `test_model_quality.py`, and a failing gate stops the artifact being written at all |
| T-405 | `explain.py` — SHAP top-3 + phrase map | M6 | T-403 | P0 | three readable reasons | every admissible feature has both directions mapped | **Done (verified)** 2026-11-18 — 13/13 admissible columns mapped in both directions, 19 tests, including one that checks the attribution sign follows the data |
| T-406 | Error analysis: 20 high-score non-converters, 20 low-score converters | M5 | T-403 | P1 | written list of what the model misses | findings recorded in the notebook and doc 14 | **Done (verified)** 2026-11-18 — both groups in report 04 with computed findings; the referral-channel pattern is recorded in docs/14 |
| T-407 | Write `models/model_card.json` + the README results table | M4 | T-403 | P0 | the headline number published | five rows, four columns, all from real runs | **Done (verified)** 2026-11-18 — the README block is **generated** from the card by `scripts/publish_results.py`, with `--check` for CI, so the two cannot disagree |

### Phase 5 — Serving (Sessions 8–9)

| ID | Task | Feature | Depends | Pri | Expected outcome | Acceptance criterion | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-501 | Move notebook code into `src/leadscore/`; `make train` end to end | M4 | T-407 | P0 | one command trains and writes artifacts | clean clone + CSV → both artifacts | **Done (verified)** 2026-11-19 — nothing was ever in a notebook (D-015); `python -m leadscore.train` runs load → validate → split → select → evaluate once → gate → write `models/` and `reports/` end to end |
| T-502 | `api/schemas.py` — Pydantic request/response models | S1 | T-501 | P0 | typed boundary | 422 on a negative visit count | **Done (verified)** 2026-11-19 — 13 fields, one per admissible column, `extra="forbid"`; a negative `total_visits` returns 422 naming the field, and `last_activity` is refused rather than ignored (D-025) |
| T-503 | `api/main.py` — five endpoints, model loaded in lifespan | S1 | T-502 | P0 | the service | `/health` returns the model version | **Done (verified)** 2026-11-19 — five endpoints, model and explainer loaded in the lifespan hook; `/health` returned `20261118-6ae06cc8` from a live server, and the app refuses to start without a model |
| T-504 | `api/store.py` + SQLite DDL; log every score | M7 | T-503 | P0 | measurable in production | 1,000 scores → 1,000 rows | **Done (verified)** 2026-11-19 — SQLite log with WAL, predictions and feedback in separate tables; a 20-lead batch writes 20 rows under one `request_id`, and a failed write still returns a score |
| T-505 | `/feedback` endpoint | M7 | T-504 | **P2** | the retraining loop's inlet | unknown `prospect_id` → 404, nothing written | **Done (verified)** 2026-11-19 — kept despite being P2, since the hours were there; 404 for an unscored lead with nothing written, 409 for a duplicate, and `live_accuracy()` becomes computable once outcomes arrive |
| T-506 | `test_api.py` — contract, validation, batch cap, latency | S1 | T-503 | P0 | the API cannot regress silently | all pass; p95 latency recorded | **Done (verified)** 2026-11-19 — 37 contract tests on a fixture-trained model; p95 latency is read back out of the prediction log and asserted under the 300 ms target |

### Phase 6 — Package, demo, CI (Session 10)

| ID | Task | Feature | Depends | Pri | Expected outcome | Acceptance criterion | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-601 | `dashboard/app.py` — three pages per doc 04, styled per doc 08 | S2 | T-506 | P1 | the demo surface | all three pages work against the API | **Done, then superseded and deleted 2026-11-27 (D-038)** — `dashboard/` no longer exists; the demo surface is the Next.js app in `web/` (T-606). The history below is kept because the bugs it records were real and the lessons carried over. — **Done (verified)** 2026-11-19; **restyled 2026-11-21 (D-035)** — the page was unreadable on a dark-mode machine because the theme was never pinned, and the grade chips had drifted to colours docs/08 explicitly argues against. Theme pinned in `.streamlit/config.toml` and copied into the image, chips realigned, page icons and a reduced-motion-aware entrance added. — three pages, logic split into `dashboard/client.py` so it is testable; **37 tests**, and all three pages rendered against the live API with zero errors via Streamlit's `AppTest` |
| T-602 | `Dockerfile` + `docker-compose.yml` (api + dashboard) | — | T-601 | P0 | one command runs everything | `docker compose up` serves both ports | **Done (untested locally)** 2026-11-19 — multi-stage, base pinned by a digest resolved from Docker Hub, non-root uid 10001, `HEALTHCHECK`, one image with `api` / `dashboard` / `both` modes. Docker is not installed here (OQ-3), so **CI proves it**: it builds the image, polls `/health` inside it and scores a lead. **Proved for real on run #4, 2026-11-21** — built, imported, served and scored on a Linux runner. Two bugs had to be fixed first and neither was findable on this machine: a Windows-only pin in the lockfile (D-031) and a missing `libgomp1` that LightGBM needs at import (D-032). Still never run locally, which the README's *What is not here* section continues to say |
| T-603 | `.github/workflows/ci.yml` — ruff, pytest, docker build, gate on main | — | T-602 | P0 | every push is checked | badge green on a fresh push | **Done (untested)** 2026-11-19 — two jobs: `check` on every push (doctor, ruff, tests, docker build, container health, a real `/score` call, image size against NFR-5) and `model` on `main` (Kaggle download, retrain, quality gate, README drift check, artifact upload). **Run #1 on 2026-11-20 failed in 16 s** at the install step — the lockfile pinned `pywin32`, which has no Linux distribution (D-031). Fixed by `scripts/lock.py`, which restores the environment markers `pip freeze` drops, and CI now checks portability before installing. **Run #2 got through lint, 266 tests and the Docker build (124 s), then failed at the container health poll** — the runtime image had no `libgomp1`, so `import lightgbm` could not resolve `libgomp.so.1` (D-032). Fixed in the Dockerfile, plus an import check inside the image so the next failure of this kind names itself. **Run #3: the `check` job is fully green** — image built, container healthy in 4 s, a lead scored through it, image size reported. The `model` job also ran for the first time: the Kaggle download, the dataset verification and **the retrain and quality gate all passed**, and it failed only on the README check, which compares a date-stamped `model_version` and so could never pass (D-033). Replaced with `publish_results.py --drift`. **Run #4 on 2026-11-21 is fully green: both jobs, every step.** The image built in 100 s, the container answered `/health` in 2 s and scored a lead; the `model` job downloaded the real dataset, retrained, passed the quality gate in 111 s, and `--drift` confirmed the retrained numbers match the published ones **with an identical test-set fingerprint** — the split reproduces across operating systems. Status: **Done (verified)** |
| T-604 | Deploy the container to a public URL (Cloud Run; Render as fallback) | — | T-602 | P0 | a public URL | a stranger can score a lead in the browser | **Dropped 2026-12-13 (D-041)** — P1 ships as a repository that runs locally; the CV links the repo, not a URL. Hugging Face made Docker Spaces PRO-only in July 2026 (D-029) and Cloud Run needs a billing account inside its free tier, and zero cost was the project's constraint. Everything a deploy needs is done and tested: the steps in `deploy/cloudrun/DEPLOY.md`, an image that honours an injected `PORT` (checked in CI and locally), `.gcloudignore` that uploads `models/` without the dataset, and `LEADSCORE_CORS_ORIGINS` as the one setting to change. Reopen it the day a card exists |
| T-606 | `web/` — the Next.js front end, four routes against the HTTP API | S2 | T-506 | P1 | the demo surface, in the production shape | the four routes work against the live API; a non-technical reader can use them without a glossary | **Done (verified)** 2026-11-27, **extended 2026-12-09** — replaces the Streamlit dashboard (D-038) and is the surface the deploy will serve. Four routes (`/`, `/rank`, `/try`, `/model`), a typed client that recomputes nothing, and CSV upload parsed in the browser. **D-039** made it readable by a non-technical reader: sixteen unexplained terms given plain-language labels from one shared table, the uvicorn command taken off the primary error screen, and `/try`'s invented 80/50 grade cut-offs deleted. **D-040** built the last three of the model card page's eight specified sections — reliability curve, score distribution by outcome, feature importance — which needed the training run to measure two things it was not measuring. Verified: 58 web tests, `tsc` clean, `eslint` clean, `next build` prerenders all four routes, and the pages answer `200` against a live API. Not verified: no browser or DOM runner was available, so the charts have not been seen rendered. Had no row in this table until 2026-12-09, while eleven files cited it as their task |
| T-605 | README: results table, architecture diagram, 60-second demo GIF | — | T-604 | P0 | the reviewer's first minute | all three present and accurate | **Done 2026-12-13** — results table generated from the card, architecture diagram, a *What is not here* section, and a quickstart that is now the demo (D-041). The 60-second GIF was specified to record the deployed demo; with T-604 dropped it has nothing to record and is dropped with it. What replaced it: the status line says the project runs locally and why, the demo section explains the no-deploy decision in the reviewer's terms rather than as an apology, and `docs/15_CODE_WALKTHROUGH.md` carries the 90-second demo script for anyone presenting it live |

### Phase 7 — Hardening (buffer, 2026-11-29)

| ID | Task | Feature | Depends | Pri | Expected outcome | Acceptance criterion | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T-701 | A friend runs the repo from the README, unaided | — | T-605 | P0 | the README is true | they succeed; every stumble is fixed | **Open, and it matters more since D-041** — with no hosted demo the README *is* the demo, so a stranger failing at step 3 is now the project's worst failure mode. CI covers part of it: a clean Linux runner installs from the lockfile, runs both suites, builds the image, starts it and scores a lead through it on every push. What CI cannot cover is the human part — the Kaggle download, Node on a strange machine, and whether the instructions read in the right order. Needs one friend and twenty minutes |
| T-702 | Secret and data sweep of the full git history | — | — | P0 | nothing leaked | grep for the data filename and key patterns finds nothing | **Done** 2026-11-21 — swept all 13 commits across every ref. 89 paths have ever existed and all are source, docs, reports or figures: no `Leads.csv`, no `.db`, no `.joblib`, no `.env`, no `kaggle.json`. Content search for `KGAT_`, `AKIA`, `ghp_`, `github_pat_`, `xoxb-`, `AIzaSy` and PEM private-key headers: the only hits are the documentation placeholder `KGAT_...`, and zero blobs match a token-shaped `KGAT_[A-Za-z0-9_-]{8,}`. Largest object in history is a 79 KB figure, so no dataset was ever staged and squashed away. Ran ahead of T-605 — it never depended on the deploy |
| T-703 | Reconcile docs 01–14 with what was actually built | — | — | P0 | docs that can be trusted | every doc's claims match the code | **Done (verified) 2026-12-14** — started 2026-11-21, ahead of T-605, which it never depended on. Done so far: README status line (it still said "the pipeline itself is not built yet" after six phases) and the CI badge added; **docs/06** reconciled with `store.py`, which had drifted in five places, with the four dropped `CHECK` constraints raised as OQ-13 rather than quietly deleted from the doc — **the owner approved them the same day and they are now implemented (D-034)**, with the log write wrapped so a rejected row never costs a caller their score; **docs/07** had a misplaced code fence rendering a paragraph as JSON, and its endpoint list and request example both verified against the live app. `tests/test_docs.py` now holds seven checks so this class of drift fails the suite instead of waiting to be read. Verified-correct already: the 5 endpoints, the 2 tables, and docs/04's three surface flows against the dashboard's three pages. **2026-12-09 (D-039, D-040):** `CLAUDE.md`'s two false rules corrected (Python version and toolchain; the calibration claim the model card had contradicted since 2026-11-18), `deploy/cloudrun/DEPLOY.md` rewritten from Streamlit fiction, README's two fabricated response values fixed, and **docs/07 corrected in five places, each verified against the running service**: the `/model-info` example was three sections behind, `/health` was documented as returning a `503` no code path produces, the error table listed `400` and `503` rows that do not exist, and the `/score/batch` example omitted a required field so the documented request would have been rejected. `web/README.md` and `web/lib/csv.ts` still described the deleted `dashboard/` in the present tense; both fixed. **2026-12-14, the closing pass — docs 02, 05, 06, 08, 09, 10, 12 and 13 reconciled, and the
sweep found a live bug.** Every "how it is verified" cell in docs/02's NFR table was checked
against something that actually runs, which is how **NFR-2 turned out to be false**: 1,000
leads took 32.5 s against a 10 s target because the batch path explained one lead at a time.
Fixed to 4.1 s with byte-identical output and pinned by a test (D-042). **NFR-3** was
specified as "`make train` twice, metrics compared" and had no such test — written, and
checked to be sensitive to the seed. **docs/06**'s model-card contract was invented in advance
and never matched the file (`trained_at`/`metrics`/`grade_bands`/`limits` against the card's
real `created_at`/`test_metrics`/`grades`/`limitations`), and it claimed an MLflow file store
that D-017 retired; replaced with the real fifteen keys plus the API's renaming of them.
**docs/09** promised Dependabot or `pip-audit` with neither present — `.github/dependabot.yml`
now exists — and claimed the model file is read-only in the container when it is copied
`--chown` to the runtime user; corrected, with the two ways to enforce it recorded.
**docs/12** listed `--drift` and `--check` one sentence apart when they contradict (D-033),
said "those two secrets" after Kaggle went to one token (D-030), and still sent the reader to a
Streamlit dashboard on port 8501. **docs/08** cited `tests/test_dashboard.py`, deleted with
D-038. **docs/13** closed A-5 (calibration was assumed necessary and measured unnecessary),
OQ-11 (the remote exists) and noted OQ-1's passed deadline; OQ-12 is restated as the project's
last open question. **docs/02** FR-9 and **docs/05**'s stack table and tree still described
Streamlit. **docs 01, 03 and 04 closed in the same pass:** doc 01 listed "live demo URL" as an objective
(reframed against D-041 — deployable is a tested property of the artifact, deployed is a
billing decision) and sent both user types to "dashboard page 1" and "dashboard page 3";
doc 03's module table pointed S2 at `dashboard/app.py`; doc 04 described "the three dashboard
journeys" and a rep who "opens the dashboard" rather than landing on `/rank` via the redirect.
**T-703 is Done 2026-12-14** — docs 01-14 now match what shipped, and `tests/test_docs.py`
holds seven of those claims as tests so this class of drift fails the suite instead of waiting
to be read |
| T-704 | LinkedIn post led by the Capture@20% number | — | T-605 | P1 | the portfolio signal | posted with the repo link | **Ready to post 2026-12-13** — no longer blocked: it waited on a demo URL that D-041 removed, so the link is the repository. The angle is in `docs/15_CODE_WALKTHROUGH.md`: lead with 44.1%, then the leakage gap — the best model in the results table is the one that is not shipped, because it reads columns that do not exist when a lead arrives |
| T-705 | Fix the platform-dependent test-set fingerprint | — | T-703 | P0 | CI can trust its own integrity check | the same held-out rows hash the same on Windows and Linux | **Done (verified) 2026-12-15** — CI run #26 reported the test set as moved. It had not: the dataset re-downloaded from Kaggle hashed identical to the local copy, the locked library versions matched, and the split recomputed locally to the published hash. `to_csv` follows `os.linesep`, so the same rows rendered CRLF on Windows and LF on Linux and hashed two ways. Pinned to LF, covered by `test_the_fingerprint_does_not_depend_on_the_platform_newline`, card and README regenerated from a local retrain (D-043) |

## Milestones

| Date | Milestone | Proof |
| --- | --- | --- |
| 2026-11-14 | Phase 1 done | public repo with a running test suite |
| 2026-11-17 | Leakage audit done | every column classified, gap quantified |
| 2026-11-20 | Challenger beats baselines | MLflow comparison |
| 2026-11-23 | Capture@20% measured | model card written |
| 2026-11-26 | API serving | `/score` live locally with reasons |
| 2026-11-28 | Public demo + green CI | URL and badge |
| 2026-11-29 | **P1 delivered** | README results table, demo GIF, doc reconciliation |

## Risks

| Risk | Likelihood | Impact | Response |
| --- | --- | --- | --- |
| Exams consume the sessions | High | slips past 2026-11-29 | cut in the doc 03 order; the leakage audit and baselines never get cut |
| Toolchain install blocked (no uv/Docker) | Confirmed today | Phase 1 cannot complete | fall back to `pip` + `venv`; defer Docker to Phase 6 and decide then (OQ-2/3) |
| The real-estate decision on 2026-11-25 lands mid-Phase-5 | Medium | a mid-flight theme change | P1 stays on X Education data either way; the re-theme is P1's *carry-over*, not a rewrite |
| LightGBM barely beats logistic regression | Medium | the headline is unimpressive | that is a publishable finding — report it and ship the simpler model |
| Free-tier host changes its limits | Low | no demo URL | Render as the fallback; the Docker image is portable |
| Dataset has no true holdout population | Certain | measured lift may not survive on new data | state the limit on the model card; this is why `/feedback` exists |
