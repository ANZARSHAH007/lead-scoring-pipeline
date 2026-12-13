# 15 — Code walkthrough: the whole flow, end to end

**Who this is for:** a developer reading this repository for the first time — including the
owner six months from now, and anybody interviewing him about it. It explains what runs, in
what order, and *why each step is there*, then shows how to present the project out loud.

It is not a tutorial on gradient boosting. It is the map of this codebase.

---

## 0. The one-sentence version

> A pipeline scores sales leads 0–100 with three plain-English reasons, measured once on
> leads it had never seen, and it refuses to ship a model that fails its own quality gate.

Everything below is detail on that sentence. If you can say it and defend it, you can
present the project.

---

## 1. The shape of the thing

Two lanes, separated by one file on disk. This is the single most important design decision
in the repository (D-002).

```
TRAINING LANE (offline, slow, runs when you say so)
  data/raw/Leads.csv
      -> schema.py        validate 9,240 x 37, fail loudly if a column moved
      -> train.py         split once, tune on CV, fit
      -> evaluate.py      measure on the held-out rows, run the quality gate
      -> models/model.joblib + models/model_card.json     <-- THE BOUNDARY
                                   |
SERVING LANE (online, fast, knows nothing about training)
                                   v
      api/main.py         loads the bundle once, serves /score and /model-info
      web/                a browser client that recomputes nothing
```

**Why it matters:** the API never retrains, never recomputes a metric, and never invents a
grade cut-off. It reads the card. That is what lets a retrain change the model's behaviour
with no code change on either side, and it is the difference between a pipeline and a script
that happens to have an endpoint bolted on.

---

## 2. The eight stages, in the order they run

### Stage 1 — Configuration, not constants (`src/leadscore/config.py`)

Every path, the random seed, the split size, the CV folds, the tuning budget, the gate floors,
the grade policy and the API limits live in one frozen `pydantic-settings` object. No magic
number appears in training or serving code.

The column lists live here too, and one test asserts that **no banned column can reach the
shipping feature set**. That test is the project's conscience in executable form.

*What to notice:* `shipping_features()` returns 13 columns. The dataset has 37.

### Stage 2 — The data contract (`src/leadscore/schema.py`)

A `pandera` schema validates the raw CSV before anything else touches it: 9,240 rows,
37 columns, the target at 38.54% positive. A renamed or retyped column fails here with a
named error instead of silently producing a worse model three steps later.

*Why a schema and not an `assert`:* an assert tells you something is wrong. A schema tells
you which column, which row, and what it expected.

### Stage 3 — The leakage decision (`reports/02_leakage_audit.md`, docs/02)

**This is the heart of the project and the thing to lead with when presenting it.**

24 of the 37 columns are excluded. Six of them are excluded for one specific reason: a sales
rep fills them in *after* contacting the lead. `Tags`, `Lead Quality` and the four
`Asymmetrique` columns are not available at the moment a lead arrives, so a model that uses
them is predicting the past.

The repository keeps one model that uses them anyway, labelled, in the results table. It
reaches **51.5%** Capture@20% against the shipped model's **44.1%**. That 7-point gap is the
exact size of the lie a careless pipeline would tell.

*The interview answer:* "The highest-scoring model in my results table is one I refuse to
ship, and the README says why."

### Stage 4 — Split once, tune on the training half (`src/leadscore/train.py`)

- One stratified split, config seed, 80/20. 1,848 leads held out.
- Every model choice — Optuna's 40 trials, the 5-fold CV, the feature decisions — happens
  inside the training half.
- **The test set is opened once, at the end.** `evaluate.fingerprint()` hashes the held-out
  rows' contents and their labels so CI can prove they did not move between runs.

*Why this is the stage people get wrong:* tuning against the test set produces a number you
cannot defend and a model that does worse in production than on your slide.

### Stage 5 — Baselines before the model (`src/leadscore/evaluate.py`)

Four approaches are measured so the fifth means something:

| approach | Capture@20% | what it is |
| --- | --- | --- |
| random order | 20.2% | the floor; calling a fifth of the list reaches a fifth of the deals |
| sort by time on site | 35.3% | **the real alternative** — one spreadsheet column |
| logistic regression | 42.6% | the standard first attempt |
| **LightGBM, shipped** | **44.1%** | the model |
| LightGBM + leaked columns | 51.5% | kept, labelled, never shipped |

*Why the spreadsheet row is the one that matters:* nobody's actual alternative to your model
is randomness. It is a sort on one column, and if you cannot beat that, you have built
nothing. Beating it by 8.8 points is the project's claim.

### Stage 6 — Calibration, measured and declined (D-020)

Three calibrators (Platt, isotonic, a beta variant) were fitted out-of-fold. **None improved
the raw model's Brier score**, so none is applied and the card records
`calibration.method: "none"`.

This is a case where the honest result is "the extra machinery did not help." The reliability
curve on `/model` is the evidence: ten bins, promised against observed, tracking closely
(0.153 against 0.151 at the low end; 0.953 against 0.937 at the high end).

*The interview answer:* "I measured calibration, it did not earn its place, and the model card
says so rather than claiming calibrated scores I did not ship."

### Stage 7 — The quality gate (`src/leadscore/evaluate.py`)

Six checks. A model that fails any one of them does not replace the current one; the card is
written to `reports/model_card_rejected.json` instead, so the evidence survives where the
serving lane cannot read it.

The checks: ROC-AUC floor, Brier ceiling, Capture@20% floor, beats the linear baseline on
ROC-AUC, **beats the linear baseline on Brier**, and the leakage check on the feature list.

*Why a gate and not a judgement call:* because the person deciding whether a model is good
enough is the same person who wants it to be good enough. Writing the thresholds down first
removes that conflict. The rule in `CLAUDE.md` is the other half of it: report the numbers,
never raise the gate to make a model pass.

### Stage 8 — Serving, and the model card as the contract

`src/leadscore/api/main.py` loads the model, its uncalibrated explainer twin (D-021) and the
card **once**, in the FastAPI lifespan hook.

- `POST /score` — one lead, 13 admissible fields, returns score, grade, probability and
  **exactly three reasons** ordered by absolute SHAP contribution.
- `POST /score/batch` — up to 1,000 leads, validated as a whole: if one is invalid nothing is
  scored, because a half-scored batch is worse than none.
- `GET /model-info` — the whole card: metrics, baselines, gain curve, reliability curve, score
  distribution, feature importance, grade bands, limits.
- `GET /health` — cheap, no inference, used by Docker and CI.

Two rules worth stealing:

1. **Every metric is `float | None`.** A metric the card does not carry is sent as `null`,
   never `0.0`. A zero-filled metric is a fabricated measurement.
2. **The grade cut-offs are never defaulted.** `Service.cutoffs` raises if the card has none.
   An invented 80/50 default was wrong by 4 and 24 points against the real 76/26 (D-039).

### The client (`web/`)

Next.js, four routes, and it is a *client*: it holds no model and computes no score.

- `/rank` — upload a CSV, get a ranked list. Parsed in the browser; the file never leaves it
  except as API payloads.
- `/try` — one lead, one score, three reasons.
- `/model` — the model card, all eight specified sections.
- `/` — redirects to `/rank`, in `next.config.ts` rather than a page component (a `redirect()`
  inside a page throws, which breaks the prerendered instant shell under `cacheComponents`).

Every number on screen comes from `/model-info`. A constant typed into the front end would be
a second source of truth and the first one to go stale.

---

## 3. The three things that make it not a tutorial project

Say these out loud in an interview. They are the difference between "I trained a model" and
"I shipped a pipeline".

1. **A leakage audit with a cost attached.** Not "I dropped some columns" — a labelled row in
   the results table showing the 7-point accuracy those columns fake.
2. **A quality gate that can say no**, with a rejected-card path proving a failed gate cannot
   poison the serving lane.
3. **A test-set fingerprint.** It hashes the held-out rows' contents, so "the split
   reproduces across operating systems" is a checked claim, not a hope. It was broken once —
   it hashed row numbers, and mutating the entire dataset did not change the hash (D-039).

---

## 4. Running it

```powershell
.venv\Scripts\python scripts\doctor.py          # 2 s preflight: env fault vs code fault
.venv\Scripts\python -m pytest -q               # 264 tests
.venv\Scripts\python -m leadscore.train         # the real pipeline, 2-3 min

.venv\Scripts\python -m uvicorn leadscore.api.main:app --port 8000
cd web; npm run dev                             # http://localhost:3000
```

`make test`, `make train`, `make smoke`, `make api` are the shortcuts.

---

## 5. How to present it

### The 90-second demo, in order

1. **Open `/rank` with a CSV already uploaded.** Lead with the outcome, not the architecture:
   "calling the top 20% of this list reaches 44% of the deals."
2. **Click one lead.** Three reasons in plain English. "The model is not a black box to the
   rep who has to make the call."
3. **Go to `/model`. Scroll to the results table.** Point at the leakage row. "This is the
   best model in the table and I will not ship it — those columns do not exist when a lead
   arrives."
4. **Point at the reliability curve.** "76 means roughly 76%, and this is how I know."
5. **Stop.** Do not narrate the Dockerfile.

### Three questions you will be asked, with the answers

- *"Why not deep learning?"* — 9,240 rows of mostly categorical tabular data. Gradient-boosted
  trees are the right tool at this size; a neural net would cost more and measure worse. The
  baselines are in the repo, so this is a measured claim.
- *"How do you know it works?"* — one stratified split, every decision made on
  cross-validation inside the training half, the held-out 1,848 leads opened once, and a
  fingerprint proving they did not move. The number I quote is the number that run produced.
- *"What is wrong with it?"* — one public dataset from one education provider, no fairness
  audit while `City` and occupation are inputs, and no live feedback loop yet. All four are in
  the model card's limits, which the UI renders and never collapses.

### The written forms

- **README** — results table generated from the card, architecture diagram, and a *What is not
  here* section. That last section is a feature: it tells a reviewer you know what you did not
  do.
- **LinkedIn** — lead with the Capture@20% number and the leakage gap. "I built a model that
  scores 51.5% and shipped the one that scores 44.1%, because the other one reads columns that
  do not exist yet" is a post people finish reading.
- **The repo itself** — `docs/14_CHANGELOG_AND_DECISIONS.md` is the strongest artefact here.
  Forty numbered decisions, each with the reasoning and the bugs that forced it. Interviewers
  read commit history and decision logs to find out whether you think; this one answers that.

### What not to do

- Do not quote the leakage row's 51.5% as the model's accuracy. Ever.
- Do not say "94% accurate". Accuracy on a 38.5%-positive target is a misleading number and
  this project exists to not mislead.
- Do not present the pipeline before the outcome. The reviewer wants to know what it does for
  a sales team first, and how it is built second.
