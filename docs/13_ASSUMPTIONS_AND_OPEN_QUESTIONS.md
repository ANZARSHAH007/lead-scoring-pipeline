# 13 — Assumptions and Open Questions

Updated 2026-11-13. Three separate things, kept separate on purpose: what is **confirmed**, what is **assumed** (and would change the build if wrong), and what is **open** (and needs an answer from the owner).

## Confirmed requirements

From the owner's P1 design doc and roadmap. Treated as decided; changing one of these is a scope change, not a clarification.

| # | Confirmed |
| --- | --- |
| C-1 | Target delivery 2026-11-29, ten sessions of 1.5–2 h |
| C-2 | Dataset: X Education `Leads.csv`, 9,240 × 37, target `Converted`, 38.54% positive |
| C-3 | Headline metric is **Capture@20%** |
| C-4 | Leakage rule, and the published leakage row in the results table |
| C-5 | Three baselines: random, one-rule (time on site), logistic regression |
| C-6 | LightGBM challenger, Optuna tuning, calibration |
| C-7 | Grades A = top 20%, B = next 30%, C = the rest |
| C-8 | Five API endpoints; SQLite prediction log; a three-page front end. ~~Streamlit~~ — the Next.js app in `web/` since D-038; the constraint was three pages over HTTP, and that held |
| C-9 | Docker Compose, GitHub Actions, CI quality gate, live demo link, README results table |
| C-10 | Cut order under time pressure: Optuna, then `/feedback`; never the leakage audit, baselines or README |
| C-11 | Repo name `lead-scoring-pipeline`, **public** from the first commit |
| C-12 | The deliverable is the **pipeline**; the dashboard is only its demo surface |

## Assumptions

Each is a decision made to keep moving. If one is wrong, the listed consequence follows — so each is worth a glance before coding starts.

| # | Assumption | If wrong |
| --- | --- | --- |
| A-1 | ~~The Kaggle version matches doc 02's figures~~ — **confirmed 2026-11-13**: 9,240 x 37, conversion rate 0.3854 exactly, every column present | one correction was needed: doc 02 mixed blank-only and blank-plus-`Select` rates. Both bases are now tabulated, and `City` (39.7% effectively missing) was added |
| A-2 | ~~`Last Activity` / `Last Notable Activity` partly encode sales contact~~ — **confirmed 2026-11-17** | they do: `SMS Sent` (62.9% / 69.4%) and `Unreachable` (68.8%) are company actions. Both columns excluded; the variant is reported as a labelled comparison (D-016) |
| A-3 | Website-behaviour columns are the strongest admissible signals | if not, the one-rule baseline is weak and the model's lift over it looks larger than it is; error analysis (T-406) catches this |
| A-4 | ~~LightGBM will beat logistic regression~~ — **confirmed 2026-11-17, narrowly** | untuned it won by +0.004 (inside fold noise); tuned, by **+0.015** (above it). The margin is real but small, so Phase 4 decides on calibration and Capture@20% too, not ROC-AUC alone |
| A-5 | ~~Calibration will be needed (boosted trees are usually overconfident)~~ — **wrong, measured 2026-11-18** | it was not needed. Three calibrators were fitted out-of-fold and none improved Brier (sigmoid and isotonic both scored worse), so nothing is wrapped and the card records `method: "none"` (D-020). The fallback written here is exactly what happened: the reliability curve was near-diagonal already, and the card now carries it as the evidence — ten bins, promised against observed, worst bin out by 8 points |
| A-6 | 9,240 rows train in seconds on a laptop CPU | if tuning is slow, cut the Optuna budget (it is already first on the cut list) |
| A-7 | A free tier can host the image within 2 GB RAM | drop SHAP from the serving path and precompute reasons, or move to Render; decided at Phase 6 |
| A-8 | SQLite is sufficient for demo traffic | the log is isolated behind `store.py`; swapping it is a one-file change |
| A-9 | No PII in P1, so `input_json` can be stored whole | the controls in doc 09 for the carry-over case are applied immediately |
| A-10 | ~~Streamlit is acceptable for the demo surface~~ — **withdrawn 2026-11-27** | it was acceptable and it shipped; the owner then wanted the production shape, so OQ-14 replaced it with Next.js (D-038). Nothing in `src/` changed, which is the evidence that the surface was never load-bearing |
| A-11 | The owner has a Kaggle account and can generate an API token | CI cannot retrain on `main`; the gate then runs on the fixture only and the real run stays local |
| A-12 | ~~University exams will consume some sessions~~ — **resolved 2026-11-13: mid-terms are done, the owner is free until finals** | capacity is now 3–4 h a day. **Finals start 2027-01-01**, so the free window ends around 2026-12-20 once revision time is allowed for |

## Open questions

Ordered by what blocks soonest. **OQ-2, OQ-3 and OQ-4 block Phase 1 and need an answer before any code is written.**

### OQ-1 — Real-estate theme decision, due 2026-11-25
Does P1 stay on the X Education dataset, or re-theme to property inquiries?
**Current plan:** P1 stays on X Education **either way** — the re-theme is a carry-over (new `config.py`, `schema.py`, API fields), not a rewrite. No action needed now; noted so the Phase-5 timing is not a surprise.
**Blocks:** nothing in P1. **Owner decision was due 2026-11-25 and was never recorded.** P1 closed on X Education on 2026-12-13, so the question is moot for this project and carries forward to P2 unanswered. Noted rather than quietly deleted: the date passed, nothing broke, because this was correctly scoped as a non-blocker.

### OQ-2 — ~~Dependency manager~~ **RESOLVED 2026-11-13: `pip` + `venv`**
`uv` is in the P1 design doc but **is not installed on this machine** (`uv: command not found`). Installing it is a machine-wide change, which needs your approval.
**Options:** (a) approve `uv` — fast, lockfile, matches the design doc, one global install; (b) `pip` + `venv` + `requirements.txt` — nothing to install, slower, weaker lockfile; (c) `uv` in CI only, `pip` locally — divergence between CI and laptop, which is the thing a lockfile exists to prevent.
**Resolved:** (b), `pip` + `venv`. The owner said to start Phase 1 without answering this explicitly, and installing `uv` is a machine-wide change that needs a clear yes, so the path that needs no install was taken. `pyproject.toml` is uv-compatible, so `uv sync` works later with no repo change. Revisit if install speed becomes a real cost.

### OQ-3 — ~~Docker: install now?~~ **RESOLVED 2026-11-19: option (c), with CI as the proof**
Docker is **not installed** (`docker: command not found`, no Docker Desktop directory). Phases 1–5 do not need it; Phase 6's `docker compose up` and the CI image build do, and it is an acceptance criterion (FR-11).
**Options:** (a) install Docker Desktop now; (b) install it at Phase 6; (c) skip local Docker and let CI build the image — the image then ships untested locally, which contradicts "a stranger can run it".
**Answer (owner, 2026-11-19):** do not install it; write the Dockerfile and compose file to spec and let CI prove them. CI now builds the image, starts the container, polls `/health` and scores a lead through it on every push, which is a stronger check than a local `docker build` that only the author ever runs. The cost is honest and recorded: T-602 is marked **Done (untested locally)** until the owner runs it by hand, and the README's *What is not here* section says so.
**Outcome, 2026-11-21:** the bet paid. CI run #4 built the image, imported every package inside it, served `/health` in 2 s and scored a lead through the container. Getting there took three red runs, and each one found a bug that a local `docker build` on Windows would not have found: a non-portable lockfile (D-031), a missing `libgomp1` (D-032), and a README check that could never pass on a retrain (D-033). The remaining gap is unchanged and still disclosed — nobody has run `docker compose up` on this machine.

### OQ-4 — ~~Python 3.11 or 3.12?~~ **RESOLVED 2026-11-13: 3.11.9**
Installed: **3.11.9** (Microsoft Store build). The design doc assumed 3.12.
**Options:** (a) target 3.11 — nothing to install, all dependencies support it; (b) install 3.12 — matches the doc, another machine-wide change for no functional gain.
**Resolved:** (a). The Store build's virtualenv quirk did **not** materialise — `.venv` was created and the suite runs from it. `requires-python = ">=3.11"`, and CI pins 3.11.

### OQ-5 — ~~Does the demo surface stay Streamlit?~~ **REOPENED and REVERSED 2026-11-27: no — replaced by a Next.js app (D-038)**
Streamlit gives a three-page UI in one file but cannot carry the generated design system beyond theme tokens (doc 08).
**Options:** (a) keep Streamlit, apply tokens via `.streamlit/config.toml`, accept its look — cheapest, and P1 is a pipeline; (b) a small static HTML + Tailwind page against the API — full design control, roughly one extra session; (c) defer the polished UI to P3, where React is on the roadmap anyway.
**Answer 2026-11-19:** Streamlit, with the design-system tokens applied as CSS in `dashboard/app.py` rather than fought over. The deliberate consequence is that the demo looks like Streamlit; P1 is a pipeline and the dashboard exists to demonstrate it. The logic that could be wrong lives in `dashboard/client.py` with 37 tests, so choosing a cheaper surface cost nothing in correctness.
**Superseded 2026-11-27 by OQ-14 (D-038).** Option (c) is effectively what happened, eight months early: the polished UI arrived in P1 rather than P3. `dashboard/` was deleted. The 37 tests that justified the cheap surface are the reason it could be: the logic they covered was in `client.py`, not in the page, so replacing the page replaced nothing that was tested.

### OQ-6 — Timezone for displayed timestamps?
Storage is UTC, settled. Display is not: the owner is in **UTC+5**.
**Options:** (a) show UTC everywhere with a `Z` suffix; (b) show local time with the offset labelled.
**Recommendation:** (a) in the API, (b) in the dashboard with the offset shown. Low impact, needs one answer.

### OQ-7 — Prediction-log retention?
How long do prediction rows live, and does the demo's log persist across restarts (doc 12)?
**Options:** (a) ephemeral in the demo, keep everything locally — simplest, nothing to manage; (b) a persistent volume with a 90-day window — needed only if live accuracy from demo traffic is ever published.
**Recommendation:** (a) for P1. Becomes mandatory to revisit if real inquiry data ever flows through (A-9).

### OQ-8 — ~~Host: Hugging Face Spaces or Render?~~ **REOPENED and RE-RESOLVED 2026-11-19: Google Cloud Run**
**First answer (owner, 2026-11-19, 14:30):** Hugging Face Spaces, Docker SDK. **Withdrawn the same afternoon**: the create-Space screen labels Docker and Gradio **Paid**, and Hugging Face confirmed in July 2026 that creating a Docker Space needs a PRO subscription ($9/month). Only Static Spaces stay free, and a static page cannot run this API.

**Second answer (owner, 2026-11-19, 15:10): Google Cloud Run**, chosen for the production-shaped workflow rather than the cheapest click-through — image to registry, immutable revision, traffic routing, scale to zero. Free allowance (180,000 vCPU-seconds, 360,000 GiB-seconds, 2M requests a month) covers this demo many times over; it needs a billing account with a card, at $0 owed. Steps in `deploy/cloudrun/DEPLOY.md`. **Render stays the no-card fallback** and takes the same image with no code change.

**The measurement that made the choice safe:** the API holds 259 MB with the model and SHAP loaded, the dashboard 137 MB, so ~400 MB together. That rules out any 256 MB tier, makes a 512 MB tier tight, and makes Cloud Run at 1 GiB comfortable.

**Superseded detail (kept for the record):** Steps are written in `deploy/huggingface/DEPLOY.md`, including the one awkward part: the Space repo carries `models/model.joblib`, which the GitHub repo deliberately does not. Render stays the fallback and needs no code change, because the image is portable on purpose. Free-tier limits are still checked at deploy time rather than trusted from memory.

### OQ-9 — Does the public demo need the API key enabled?
A public `/score/batch` accepting 1,000 leads is cheap to abuse.
**Recommendation:** ship open, watch it, set `LEADSCORE_API_KEY` and add per-IP rate limiting only if abused. **No action now.**

### OQ-10 — ~~Should CI download the dataset on `main`?~~ **RESOLVED 2026-11-19: yes, option (a)**
It needs the Kaggle token as a repo secret (A-11), in a **public** repo. GitHub secrets are not exposed to forked-PR builds, so this is safe, but it is worth a conscious yes.
**Options:** (a) yes — CI retrains and runs the real gate; (b) no — CI gates on the fixture only, the real gate runs locally and its numbers are pasted into the PR.
**Answer (owner, 2026-11-19):** yes. The `model` job in `.github/workflows/ci.yml` runs on pushes to `main` only, downloads the dataset with `KAGGLE_API_TOKEN` from repository secrets, retrains, and fails the build if the quality gate refuses the model. **The owner must add that one secret** under Settings → Secrets and variables → Actions (Kaggle moved to a single `KGAT_...` token in 2026, D-030); until then that job fails with a message saying exactly that, which is better than skipping silently. Forked-PR builds never receive the secrets, so the public repo stays safe.

### OQ-11 — How is the GitHub repo created? `gh` is not installed.
**Options:** (a) create it in the browser, then `git remote add` — no install; (b) install the GitHub CLI.
**RESOLVED — option (a), and it was done.** `ANZARSHAH007/lead-scoring-pipeline` is public, `origin` points at it, and `git ls-remote` shows `refs/heads/main` at the same commit as local `HEAD`. T-702 swept all 13 commits for the dataset, models, databases and secrets and found none. This entry read "Still owner action" until 2026-12-09, long after the CI badge in the README was already pointing at the remote.

### OQ-13 — ~~Should the prediction log enforce its own `CHECK` constraints?~~ **RESOLVED 2026-11-21: yes, with the write wrapped**
docs/06 was written with four `CHECK` constraints (`score` 0–100, `probability` 0–1, `grade`
in A/B/C, `converted` in 0/1). `store.py` never implemented them, and T-703 found the gap on
2026-11-21.
**The case for adding them:** the database stops depending on the application being correct.
If a future model, a migration or a direct `sqlite3` session writes a score of 137, the table
refuses it instead of storing it and letting it surface later as a wrong number in a report.
**The case against:** the log write happens on the request path. A constraint violation would
turn a logging failure into a failed *scoring* request — the caller loses a score because the
audit trail objected. That trade has to be deliberate, and it would need the write wrapped so
a rejected log row is recorded and swallowed rather than raised.
**Also note:** SQLite cannot add a `CHECK` to an existing table. Adoption means new databases
only, or a table rebuild. The log is git-ignored and disposable, so in practice this is
cheap now and expensive later.
**Answer (owner, 2026-11-21):** add them, with the log write wrapped so a rejected row is
logged and never raised to the caller. Implemented as D-034: four constraints, a per-row
guard on batch writes so one bad row costs one row, and a warning when an older log file is
opened that cannot gain them. Seven tests cover it, including the one that matters most —
scoring still returns 200 when the log refuses to write.

### OQ-14 — Does P1 get a Next.js/React front end as well as the Streamlit demo?
Raised by the owner on 2026-11-21, after several passes on the dashboard's appearance: a
Streamlit app looks like a Streamlit app, and a reviewer opening the demo link sees that
before they see anything else.
**It is not a rewrite.** The API is the product; Streamlit is one client of it and a Next.js
app would be a second. Nothing in `src/` changes. What it does cost: a Node toolchain, three
pages rebuilt, charts, **CORS on the API** (currently unconfigured, since the only caller is
server-side), a second deployment and CI for it. Two to three days, honestly counted.
**Superseded 2026-11-27: the front end was built and Streamlit deleted (D-038), before the deploy.** The owner's reason was that Streamlit teaches nothing about serving a model to a real product, which is the thing a portfolio is meant to show. Recorded as a deliberate re-ordering rather than a slip: the live URL is still the larger gap.

**Earlier answer (owner, 2026-11-21): deploy to Cloud Run first, then decide.** The live link is the
larger gap — with eight days to delivery and six projects after this one, the demo that
exists beats the demo that would look better. If time remains before 2026-11-29, the React
client is upside rather than risk, because the thing it talks to is already built and tested.
**Blocks:** nothing. **Revisit:** after T-604.

### OQ-12 — Who is the "friend" for the T-701 README run-through?
The roadmap requires someone else to run the repo unaided. Needs a real person named. **Owner
action, and since D-041 it is the most consequential one left.**

With no hosted demo, the README *is* the demo. A reviewer's entire experience of this project
is: clone, read, run. CI covers the machine half — a clean Linux runner installs from the
lockfile, runs 264 Python tests and 58 front-end tests, builds the image, starts it and scores
a lead through it on every push — so "it works somewhere that is not the author's laptop" is
tested. What CI cannot test is the human half: whether the Kaggle download step is followable,
whether Node is obvious as a prerequisite, and whether the instructions are in the order a
stranger needs them. One person, twenty minutes, and every stumble becomes a README fix.

## How this doc is used

A task that depends on an open question is marked `Blocked` in doc 11 and is not started on a guess. When a question is answered, the answer moves to **Confirmed** here, the decision and its reasoning go into doc 14, and the blocked task's status changes in the same session.
