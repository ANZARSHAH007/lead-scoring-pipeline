# 14 — Changelog and Decisions

Two sections. **Decisions** are permanent: each records what was chosen, what was rejected, and why, so a future session does not re-litigate it. **Changelog** records what actually changed, dated.

---

## Decisions

### D-001 — The deliverable is a pipeline, not an application
**Date:** 2026-11-13 · **Status:** accepted

**Context.** The initial framing was "an app". The owner corrected it: the target is an AI pipeline.

**Decision.** Weight the project and its docs toward data contract, training, evaluation, calibration, explanation, serving and the retraining loop. The Streamlit dashboard is a demo surface with no business logic.

**Rejected.** A UI-first build. It would have produced a nice-looking page over an unmeasured model, which is the exact failure mode the roadmap's gap table is designed to avoid.

**Consequence.** Doc 08 is short and honest about Streamlit's limits; docs 02, 03, 05, 06 and 10 carry the weight. The dashboard never imports the model — it speaks HTTP, like a CRM would.

---

### D-002 — Training and serving are split by one file
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** Training writes `models/model.joblib` + `model_card.json`; serving only loads them. The two lanes share no code path beyond the fitted pipeline object.

**Why.** Retraining never touches the API. Rollback is swapping one artifact. The model is immutable at runtime, so instances cannot disagree.

**Rejected.** Training inside the API process (would couple deploy to retrain, and make rollback a code change); a model registry service (nothing to register — two files and MLflow are enough at this size).

---

### D-003 — All preprocessing lives inside the fitted pipeline
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** Cleaning and encoding sit in a scikit-learn `ColumnTransformer` that is saved *with* the model. The API never transforms a raw column by hand.

**Why.** Training/serving skew is the most common silent failure in deployed ML, and it is structurally impossible if there is only one transformer and it travels with the model.

**Consequence.** An unseen category is handled by the transformer (`→ Other`), not by API code. Feature names round-trip through save/load, so SHAP and `/model-info` agree.

---

### D-004 — Leakage control is a product requirement, not a modelling detail
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** A column is admissible only if known at scoring time. `Tags`, `Lead Quality` and the four `Asymmetrique` columns are banned from the shipping model and appear only in a labelled, unshippable "leakage row" of the results table. The audit records a yes/no decision for all 37 columns.

**Why.** Those columns are filled in by sales *after* contacting the lead, so a model using them scores leads it could never have scored in reality. Many public notebooks on this dataset report high accuracy this way. Publishing both numbers is the single most credible thing this repo can do.

**Consequence.** The headline number is lower than published notebooks' — and true. The README says why, so the comparison does not read as underperformance.

---

### D-005 — Capture@20% is the headline metric
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** ROC-AUC, PR-AUC and Brier are reported; **Capture@20%** leads.

**Why.** A sales manager does not act on AUC. "Call the top 20% and you reach X% of conversions" is a decision. The one-rule baseline (sort by time on site) is the honest bar, because it is what the team would otherwise do by hand.

---

### D-006 — Calibration is required, not optional
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** Check the reliability curve and the Brier score; wrap in `CalibratedClassifierCV` if the model is mis-confident. Grade cut-offs come from validation data and are stored in the model card.

**Why.** The product is a 0–100 *score*. If 70 does not mean roughly a 70% chance, the number is decoration and the grade bands are arbitrary.

**Consequence.** The dashboard reads bands from `/model-info`; a band is never hardcoded in UI code.

---

### D-007 — The quality gate runs as a test in CI
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** A retrained model ships only if test ROC-AUC beats logistic regression and Brier does not worsen. The gate is a `pytest` test, so CI fails on a model regression exactly as it fails on a broken import. A shuffled-label model must be rejected, which tests the gate itself.

**Rejected.** Eyeballing metrics in a notebook — the thing that makes this not a notebook project is that the build can fail.

**Rule.** Report the numbers; never raise the gate to make a model pass.

---

### D-008 — Two tables in the prediction log, with `input_json` stored whole
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** `predictions` and `feedback` as separate tables; the request payload kept as a JSON blob; `model_version` on every row.

**Why.** A score is a fact at a time; an outcome arrives later and may never arrive — so feedback must not rewrite history. The admissible feature list will change between model versions, and a JSON blob survives that without a schema migration. Accuracy is meaningless unless it is per model version.

**Rejected.** One wide table with a column per feature (migration on every model change); a full ORM (two tables; raw parameterised SQL is clearer and has no dependency).

---

### D-009 — SQLite now, isolated behind one module
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** SQLite, with every statement confined to `api/store.py`.

**Why.** Zero setup, one file, ample for demo volume. The isolation is the point: the capstone's swap to Postgres is a one-file change, and the known single-writer limit is written down rather than discovered.

---

### D-010 — Methodology from the Vibe Coding guide, stack from the project
**Date:** 2026-11-13 · **Status:** accepted

**Context.** The reference guide (read 2026-11-13) prescribes planning before prompting, docs as the AI's context, small vertical slices, and a loop of read → plan → implement → test → review → commit → update docs. It also recommends a stack: Next.js, TypeScript, Tailwind, Supabase, Vercel.

**Decision.** Adopt the **methodology** in full — it is why docs 01–14 exist before any code, and it is encoded in `CLAUDE.md`'s session loop. **Do not** adopt the recommended stack: this is a Python tabular-ML pipeline, and Next.js/Supabase would add a frontend and a hosted database to a service whose job is to return a number.

**Mapping of the guide's doc set onto this one:** PRD → 01+02, ARCHITECTURE → 05, DESIGN → 08 + `design-system/`, RULES → `CLAUDE.md`, TASKS → 11, DECISIONS → this file, TEST_PLAN → 10, SECURITY → 09, README and `.env.example` → as named.

---

### D-011 — Design system generated, not invented
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** Tokens come from the UI/UX Pro Max skill for category *Analytics Dashboard* at variance 3 / motion 2 / density 8, persisted to `design-system/lead-scoring-pipeline/MASTER.md`: `#1E40AF` primary, `#D97706` accent, Fira Code headings, Fira Sans body, dense spacing scale.

**Why.** The dials match the product honestly — an internal data tool read by someone scanning 200 rows wants density and restraint, not motion and ornament. A monospaced heading font suits a tool whose content is numbers.

**Deviation recorded.** Grade C uses muted grey, **not** the destructive red. A C lead is deprioritised, not an error, and red is reserved for actual errors. Grades also carry their letter, so colour is never the only encoding.

**Limit accepted.** Streamlit honours theme tokens and nothing more; see OQ-5.

---

### D-012 — Repo is `lead-scoring-pipeline`, public from the first commit
**Date:** 2026-11-13 · **Status:** accepted

**Decision.** Name states the deliverable (pipeline, not just an API) and survives the real-estate re-theme. Public from commit one.

**Why.** A private portfolio repo proves nothing: the CI badge, the demo link and the commit history only count if a stranger can open them. The `.gitignore` already excludes the dataset, models, the prediction DB and all secrets, so there is nothing sensitive to expose.

**Consequence.** The README states "in progress" and the results table stays blank until a real run fills it. Nothing unmeasured is ever published as a result.

---

### D-013 — Python 3.11, pip and venv; no machine-wide install
**Date:** 2026-11-13 · **Status:** accepted

**Context.** The machine has Python 3.11.9 and **no** `uv`, `docker` or `gh`. The design doc assumed 3.12 + uv + Docker. Installing any of them is a machine-wide change, which the owner's initialization prompt says needs approval.

**Proposal.** Target 3.11 (no install, every dependency supports it); approve `uv` (OQ-2); defer Docker to Phase 6 (OQ-3); create the GitHub repo in the browser instead of installing `gh` (OQ-11).

**Decision.** Python 3.11.9, `pip` + `venv` in a project-local `.venv`, Docker deferred to Phase 6, GitHub repo created in the browser. Nothing machine-wide was installed, because the owner's go-ahead for Phase 1 was not an explicit yes to installing `uv`, and a venv is project-local and reversible where a global tool is not.

**Consequence.** `pyproject.toml` stays uv-compatible — `uv sync` works later with no repo change. `make` is also absent, so every Makefile target has its raw command in the README. The full dependency install (`make install`) is therefore **untested**; only the Phase 1 subset has actually been installed and run.

---

### D-014 — Chart marks use #2563EB, not the UI primary
**Date:** 2026-11-13 · **Status:** accepted

**Context.** The design system's primary is `#1E40AF`. Run through the palette validator, it
**fails the lightness band** for data marks (L 0.424, outside 0.43–0.77): it is a good colour
for text and chrome and too dark for a filled mark.

**Decision.** Chart marks use `#2563EB` (first series) and `#D97706` (second series, the
design system's accent unchanged). UI chrome keeps `#1E40AF`. The pair passes all six checks:
lightness band, chroma floor, CVD separation (ΔE 32.3 protan, 29.3 tritan), normal-vision
separation (ΔE 38.3) and contrast against the surface.

**Why it is written down.** The validator was run rather than the colours eyeballed, and the
next person to add a chart needs to know the chart palette deliberately differs from the UI
palette instead of "fixing" it back. Tokens live in `src/leadscore/plotting.py`.

---

### D-015 — Analysis ships as markdown reports, not notebooks
**Date:** 2026-11-13 · **Status:** accepted

**Context.** The roadmap named `notebooks/01_eda.ipynb` and `notebooks/02_leakage_audit.ipynb`.

**Decision.** The analysis is a script in `scripts/` that writes a markdown report and PNG
figures into `reports/`, both committed.

**Why.** A committed notebook is JSON with embedded image blobs: it cannot be reviewed in a
diff, and the owner reviews every change before it enters history. A markdown report reads in
any editor's preview, and re-running the script reproduces it exactly. Notebooks stay useful
for throwaway exploration; they are just not the artefact.

**Rejected.** Committing executed notebooks (unreviewable), and stripping outputs before
commit (then the analysis is not in the repo at all).

---

### D-016 — The activity columns are excluded
**Date:** 2026-11-17 · **Status:** accepted

**Context.** `Last Activity` and `Last Notable Activity` were the one group docs/02 refused to
decide in advance, pending measurement. Measured, their values split into two kinds:

| Value | Conversion | Who did it |
| --- | ---: | --- |
| `Email Opened` | 36.5% | the lead |
| `Olark Chat Conversation` | 8.6% | the lead |
| `SMS Sent` | 62.9% / 69.4% | **the company** |
| `Unreachable` | 68.8% | **the company** |

**Decision.** Both columns are excluded from the shipping model. The shipping feature set is
frozen at **13 columns**. The variant that includes them is reported as a labelled comparison,
exactly as the sales-filled row is.

**Why.** `SMS Sent` is an outbound message and `Unreachable` is the outcome of a call attempt.
Neither can exist for a lead that has just arrived, which is the definition of a feature that
is not known at scoring time. Keeping them would have been the same mistake as keeping `Tags`,
made quieter by a smaller number.

**Cost, stated plainly.** 0.897 → 0.866 cross-validated ROC-AUC. The published headline is
lower because it is true.

**Rejected.** Keeping both (contradicts the project's own rule, and a reviewer who opens the
value list finds `SMS Sent` immediately). Filtering to lead-initiated values only (at scoring
time a fresh lead has no activity at all, so the feature would be almost always missing in
production — training and serving distributions would not match, for more code and no gain).

---

### D-017 — MLflow tracks to local SQLite, and the package is installed editable
**Date:** 2026-11-17 · **Status:** accepted

**Context.** Two things broke on contact with the real toolchain rather than in planning.

1. **MLflow 3.18 retired the plain file store.** `file:./mlruns` now raises outright:
   *"The filesystem tracking backend is in maintenance mode… migrate to a database backend."*
   docs/05 had specified the file store.
2. **`python -m leadscore.train` could not import the package.** The test suite reaches `src/`
   through pytest's `pythonpath`, which does nothing for a module run, so the documented
   command failed on a clean checkout.

**Decision.** Track to `sqlite:///mlflow.db` — still local, still no server and no account,
and the supported path going forward. Install the package editable (`pip install -e .`), which
is what the README already told a reader to do.

**Why not `MLFLOW_ALLOW_FILE_STORE=true`.** It silences the error and keeps a backend its own
maintainers have deprecated. Setting an opt-out flag to postpone a migration is the kind of
shortcut this project exists to avoid, and the SQLite switch cost one config line.

**Consequence.** `mlflow.db` is git-ignored alongside `mlruns/` and `mlartifacts/`.
`.env.example`, docs/05 and docs/12 updated.

### D-018 — A truncated metric axis must keep the baseline visible, enforced in code

**Date** 2026-11-17 · **Status** accepted

Report 03's first chart was a bar chart of cross-validated ROC-AUC with the x-axis starting at
0.45. The gap between LightGBM (0.8825) and logistic regression (0.8679) filled a third of the
plot. The difference is 0.0146. The chart was not wrong about the numbers and was still
misleading about the finding, which is worse than being wrong, because nothing in it is
checkable by a reader.

The rule now: a metric axis may start above zero only if the chance line stays on the chart,
and marks that invite length comparison (bars) are replaced by marks that carry their own
spread (a dot and a whisker). `plotting.metric_axis` raises `ValueError` when the chance value
falls outside the limits, so the rule is enforced where charts are drawn rather than
remembered from a doc. Eight tests in `test_plotting.py` hold it.

**Rejected:** writing the rule into docs/08 and relying on care. The mistake was made *after*
docs/08 was written, by the author of docs/08.

### D-019 — Dependencies are pinned in `requirements.lock`, and `sqlalchemy` stays below 2.1

**Date** 2026-11-17, revised 2026-11-18 · **Status** accepted

Two of Phase 3's three bugs were environment facts, not logic: MLflow had moved to 3.18 under
a floating `mlflow>=2.16` bound and retired the plain file store, and the package was never
installed, so `python -m leadscore.train` could not import it. Neither was visible to `ruff`
or to 81 unit tests.

So: `requirements.lock` pins the 111-package resolution that actually works, the pyproject
floor is raised to `mlflow>=3.1` so a 2.x file store cannot return, and `scripts/doctor.py`
proves the configured store accepts a run by writing a probe run into a temporary database
rather than trusting the URI string.

**The SQLAlchemy pin.** Adding the lockfile surfaced a second-order problem. MLflow 3.18
declares `lazy="noload"` on a relationship in its *MCP server registry* tables — code this
project never calls — and SQLAlchemy 2.1 deprecates that loader strategy. The warning is
emitted when SQLAlchemy configures its mappers, which the first query triggers, so no change
to how this project reads runs can avoid it, and this project's pytest config turns
`DeprecationWarning` into an error.

The first attempt was a message-matched `ignore` in `filterwarnings`. That was wrong, and it
was reverted on 2026-11-18: a suppressed warning is a warning that is still there, and a
project with one exception in its filter soon has four. Nothing in the dependency set needs
2.1 — `alembic` wants `>=2.0`, `optuna` `>=1.4.2`, MLflow `>=1.4,<3` — so the condition
itself was removed: `sqlalchemy>=2.0,<2.1` in pyproject, `SQLAlchemy==2.0.58` in the lockfile.
`filterwarnings` is back to a single strict line with no exceptions, and 103 tests pass with
nothing silenced.

Revisit when MLflow drops the deprecated strategy; the pin is then deleted, not widened.

**Rejected:** relaxing `error::DeprecationWarning` to a warning. That filter is how a
deprecation in our own code gets noticed; trading it away to silence someone else's would cost
more than it saves.

**Rejected:** keeping the narrow `ignore`. It works, and it hides a fact about the dependency
set behind a line in a config file. Pinning states the same fact where a reader installing the
project will see it.

### D-020 - No calibrator is applied, because none of them helped

**Date** 2026-11-18 - **Status** accepted

The plan assumed the gradient booster would be over-confident and would need wrapping in
`CalibratedClassifierCV`; the README's table even had a row reading "LightGBM (calibrated)"
written in advance. Measured on out-of-fold predictions from the training split:

| Method | Out-of-fold Brier |
| --- | ---: |
| none | **0.13119** |
| sigmoid | 0.13145 |
| isotonic | 0.13195 |

The differences are in the fourth decimal place - noise. The tuned model runs 500 trees at a
learning rate of 0.0107, which is slow enough that it never reaches the over-confidence that
makes calibration necessary, and the reliability curve in report 04 sits on the diagonal
without help.

So nothing is wrapped around the model, and the published row says "**LightGBM (tuned, no
calibrator needed)**". `evaluate.shipping_label()` derives that string from the chosen
method, so the table cannot claim a calibrator that was not applied. The comparison stays in
the pipeline: if a future retrain does need one, it will be chosen the same way and the label
will change by itself.

**Rejected:** applying isotonic anyway "because it is good practice". It would have cost
0.0008 of Brier and made the table's claim true by changing the model to fit the label.

### D-021 - Explanations come from an uncalibrated twin of the shipped model

**Date** 2026-11-18 - **Status** accepted

SHAP's `TreeExplainer` needs a tree model. A `CalibratedClassifierCV` is not one, so a
calibrated model cannot be explained directly. Rather than switch to a slower model-agnostic
explainer, the bundle in `models/model.joblib` carries two objects: the model that scores,
and an uncalibrated LightGBM twin fitted on the same rows that explains.

This is sound because calibration is monotone: it can change what a score *means* but not
the order of the leads or the sign of a feature's contribution. The card states it in
`selection.explanations_from` rather than leaving it to be discovered.

On this run the point is moot - no calibrator was applied (D-020), so the twin is the model.
It stays in the design because the next retrain may well need one.

### D-022 - The held-out rows have a ledger and a fingerprint

**Date** 2026-11-18 - **Status** accepted

"The test set is evaluated exactly once" was a promise in three documents and nothing in the
code could tell whether it had been kept. Now:

* every read goes through `evaluate.record_opening()`, and the count is published in the card
  as `data.test_set_openings`. A reader can see that it says 1;
* `evaluate.fingerprint()` hashes the held-out row identifiers into the card, so two runs can
  be compared - same hash, same rows, comparable numbers;
* `evaluate_on_test` refuses to score two models on different held-out rows, which is how the
  leakage row and the shipping row are kept honest against each other;
* a second read in one process logs a warning naming both readers.

None of this prevents misuse. It makes misuse visible, which is the most a tool can do about
a discipline problem.

### D-023 - A test wrote over the real model card, and the guard is now generated

**Date** 2026-11-18 - **Status** accepted

The Phase 4 smoke test pointed `reports_dir` and `model_path` at a temporary directory and
left `model_card_path` at its default. Because a relative default resolves against the
project root (T-112), the fixture run wrote synthetic numbers and a stubbed quality gate over
the real `models/model_card.json`. It was caught by reading the card and noticing that the
gate check said "stubbed for this test".

This is the same bug as the hardcoded reports path from 2026-11-17, and it survived because
the guard test listed the paths it checked by hand. The guard now enumerates every `Path`
field on `Settings` through `model_fields` and asserts each one resolves inside the temporary
directory, so a path field added later is covered the day it is added. Verified by hashing
the real card before and after a full test run: unchanged.

**The lesson recorded rather than absorbed:** a guard written as a list of things to check is
only as good as the author's memory. A guard that enumerates its subject is as good as the
code.

### D-024 - The test client needs `httpx2`, not `httpx`

**Date** 2026-11-19 - **Status** accepted

`pyproject.toml` had carried `httpx>=0.27` in its dev extras since Phase 1, written from
memory of how FastAPI's `TestClient` used to work. Starlette 1.10 moved the client onto
`httpx2`, and the import fails outright with a message naming the right package - which is
the good kind of upstream change, because it cannot be mistaken for anything else.

The dev extra now reads `httpx2>=0.1`, the lockfile pins `httpx2==2.16.2`, and the comment
beside it says why so that nobody "fixes" it back. This is the third time a floating
dependency has moved under this project (D-017, D-019), and the third time the lockfile is
what makes the fix stick.

### D-025 - The API refuses `last_activity` rather than ignoring it

**Date** 2026-11-19 - **Status** accepted

The first draft of docs/07 listed `last_activity` in the request body. That was written
before D-016 excluded the activity columns as leakage, so the shipping model has no such
feature and could not use the value if it arrived.

Three options, and the middle one is the trap:

1. **accept and use it** - impossible; the fitted transformer has no such column;
2. **accept and ignore it** - the API would take a field, say nothing, and return a score
   that the caller believes was informed by it. A quiet lie at the boundary;
3. **refuse it** - `extra="forbid"` returns 422 naming the field.

Option 3. A caller who sends it learns immediately, from the error, that this model does not
use post-contact information - which is the single most important thing to understand about
this project. The request body now carries exactly the 13 admissible columns, docs/07 says
so, and `test_api.py` asserts the field map matches `config.shipping_features()` so the two
cannot drift apart.

### D-026 - The dashboard's logic lives outside the Streamlit script

**Date** 2026-11-19 - **Status** accepted

A Streamlit script renders as it runs, which makes it awkward to test and tempting to leave
untested. The parts of the dashboard that can be wrong on their own - reading an upload,
deciding whether it is usable, mapping it to API payloads, interpreting an error - are
therefore in `dashboard/client.py`, and `app.py` only draws.

That split paid for itself immediately: **37 tests** cover the client, including a test that
every generated payload validates against the real `api.schemas.Lead` model, which is the
strongest check available without a running server. Two bugs were caught by it before the
page was ever opened - `prospect_id` being reported as an unknown column, and a CSV exported
elsewhere not parsing its booleans.

The pages themselves are rendered by Streamlit's own `AppTest`, so a page that raises fails
the suite rather than showing a stack trace to a visitor.

**Rejected:** testing the dashboard through a browser driver. It would be slower, flakier,
and would mostly test Streamlit.

### D-027 - The synthetic fixture gets per-column levels

**Date** 2026-11-19 - **Status** accepted

`fixtures.synthetic_leads` filled every form column from one shared list, which was fine
while the fixture was only a shape for tests. Phase 6 made it visible: the dashboard's empty
state offers a sample CSV built from it, and that sample had specialisations in the `city`
column and lead origins in `lead_source`.

A sample file is the first data a reviewer sees, and one full of nonsense teaches the wrong
thing about the dataset. So origin, source and each form column now draw from their own
plausible levels, with `Select` still the most common value in the columns where the real form
offers it. All 229 existing tests passed unchanged afterwards, which is the useful part: they
were written against properties, not against particular values.

### D-028 - Docker is proved by CI rather than installed locally

**Date** 2026-11-19 - **Status** accepted

Docker is not installed on the owner's machine and installing it is a machine-wide change
(OQ-3). The options were to install it, to skip the container, or to write the image and let
CI prove it. The owner chose the third.

CI now builds the image on every push, starts the container, polls `/health`, scores a lead
through it and reports the image size against the 1.5 GB target in NFR-5. That is a stronger
check than a local `docker build` only the author ever runs - but it is not the same as the
owner having run `docker compose up`, so T-602 is marked **Done (untested locally)** and the
README's *What is not here* section says so plainly rather than implying a verified container.

**Rejected:** marking T-602 `Done (verified)` on the strength of a CI run that has not
happened yet. The workflow has never executed; the first push is what makes it real.

### Next decision
### D-029 - The demo goes to Cloud Run, because Hugging Face started charging for Docker

**Date** 2026-11-19 - **Status** accepted, replacing the host half of D-0xx planning in docs/12

Phase 6 was written against Hugging Face Spaces with the Docker SDK, free. On the day of the
deploy the create-Space screen showed **Docker: Paid**, and Hugging Face's docs confirm that
since July 2026 creating a Gradio or Docker Space requires a PRO subscription ($9/month).
Only Static Spaces remain free, and a static page cannot run a FastAPI service.

The owner's call was to keep Docker and go to a production-shaped host rather than take the
cheapest route: **Google Cloud Run**, in `asia-south1`. The reasoning was explicitly about
learning the industrial pattern - image to registry, immutable revision, traffic routing,
scale to zero - on a project already understood end to end, because that knowledge carries
into P5 and P7 where there is real infrastructure.

**What made it a safe choice rather than a hopeful one:** the memory was measured first. The
API holds **259 MB** with the model and SHAP loaded; the dashboard holds **137 MB**; about
400 MB together. That rules out any 256 MB free tier, makes a 512 MB tier (Render, Koyeb)
tight but viable, and makes Cloud Run at 1 GiB comfortable while still inside the free
allowance of 360,000 GiB-seconds a month.

**The cost of the choice, stated plainly:** Cloud Run needs a billing account with a card on
file, even though the demo should owe nothing. Render remains the no-card fallback and takes
the same image with no code change - which is the dividend of having built a portable
container rather than a host-specific app.

**A trap found while writing the guide:** `gcloud builds submit` falls back to `.gitignore`
when there is no `.gcloudignore`. `models/` is git-ignored on purpose, so the build would
have succeeded and the container would have died at startup with `no model at
/app/models/model.joblib` - the same failure the Spaces guide warned about at step 4, in a
different disguise. `.gcloudignore` now inverts the rule deliberately and says why in a
comment.

**What this episode is really evidence for:** docs/12 was written in Phase 0 with the line
"limits change, so they are checked at deploy time rather than trusted from memory". That
sentence looked like boilerplate. It was the most valuable line in the document.

### Next decision
### D-030 - Kaggle issues one token now, not a username and a key

**Date** 2026-11-20 - **Status** accepted

Kaggle replaced the `kaggle.json` username-and-key pair with a single `KGAT_...` token read
from `KAGGLE_API_TOKEN`, or from `~/.kaggle/access_token`. The CI job and the setup
instructions were written against the old scheme and would have failed on the first real run.

Now: one repository secret, `KAGGLE_API_TOKEN`; `.gitignore` covers `access_token` and
`.kaggle/` as well as `kaggle.json`; `.env.example` and docs/09 describe the new shape.

**Verified with the real token before relying on it** (the owner supplied it deliberately for
this check): `kaggle datasets download -d ashydv/leads-dataset --unzip` succeeded with only
`KAGGLE_API_TOKEN` set, and `scripts/check_data.py` on the freshly downloaded file passed all
12 checks with drift 0.0000 against the documented shape. So the CI retrain will see the same
data this project's results came from - which was worth knowing before a retrain could
quietly produce a different model.

### D-031 - A lockfile taken from `pip freeze` on Windows is not portable

**Date** 2026-11-20 - **Status** accepted

CI run #1 failed in 16 seconds. The cause was not the Dockerfile, the tests, or the workflow:
`requirements.lock` contained `pywin32==312`, because `pip freeze` writes what is installed
and strips the environment marker that `docker` declares (`pywin32>=304; sys_platform ==
"win32"`). There is no Linux distribution of `pywin32`, so the install died immediately.

Two things came out of it, and the second matters more than the first.

**The fix:** `scripts/lock.py` regenerates the lockfile and restores the markers for the
platform-specific packages, and `make lock` now calls it instead of running a bare freeze.
Simulating a Linux install against the repaired file: 135 packages install, `pywin32` and
`colorama` are correctly skipped.

**The thing the failure exposed:** the lockfile was also **missing Streamlit**. It was
installed during Phase 6 and the lock was never regenerated, so the Docker image - which
installs from that file - would have had no Streamlit at all. CI's health check runs the
container in `api` mode, so a green run would not have caught it; the dashboard would simply
have been broken in the only place it mattered. A failure in one dependency exposed a hole in
another, which is the argument for having the pipeline run at all.

CI now runs `scripts/lock.py --check` **before** installing, so this class of problem is
reported in one second rather than discovered ten seconds later with a confusing message.

### D-032 - A Python package can install and still not import: libgomp1

**Date** 2026-11-20 - **Status** accepted

CI run #2 was real progress: the lockfile check passed, the install passed, doctor passed,
ruff passed, all 266 tests passed, and - for the first time - **the Docker image built**, in
124 seconds. Then the health poll failed after 38 seconds with "the container never became
healthy", and the two steps that would have told us anything were skipped.

The cause is not in our code. LightGBM's Linux wheel links dynamically against the OpenMP
runtime, `libgomp.so.1`, and the `python:3.11-slim` base image does not ship it. `pip install
lightgbm` therefore succeeds - pip resolves Python dependencies, not shared libraries - and
`import lightgbm` then fails with "libgomp.so.1: cannot open shared object file". The API
refuses to start without a model, so the process exited and nothing ever bound port 8000.

It is invisible on Windows, where the wheel carries its own OpenMP runtime, and invisible to
the test suite, which runs on the host rather than in the image. Only building and *starting*
the container can find it, which is the argument for CI doing both.

**The fix:** `libgomp1` is installed alongside `curl` in the runtime stage.

**The more useful fix:** a 2-second step, `Imports work inside the image`, that imports every
third-party package the image is supposed to contain - lightgbm, shap, sklearn, fastapi,
uvicorn, streamlit - plus `leadscore.api.main` and `dashboard.client`. A missing shared
library now reports itself by name in the first line of output instead of as a 30-second
silence. The poll loop also watches for the container *exiting* and prints the exit code and
the logs immediately, rather than waiting out a timeout for a process that is already dead.

The pattern across D-031 and D-032 is the same: the Python-level check (a lockfile, a test
suite) passed, and the thing that broke was one layer below it. Each failure was only
findable by running the artifact that ships, not the one in the working tree.

### D-033 - CI cannot ask for a byte-identical README; it can ask for the same numbers

**Date** 2026-11-20 - **Status** accepted

Run #3 was the first good one. The `check` job went fully green: the image built in 122 s,
the imports step passed, the container answered `/health` in **4 seconds**, a lead was scored
through it, and the image size was reported. The `model` job then ran for the first time -
the Kaggle token worked, `check_data.py` passed, and the retrain and the quality gate
**both passed** in 117 s. One step failed, and it was the wrong step to have written.

`publish_results.py --check` asks whether the README is byte-identical to what the current
model card generates. That is the right question on the owner's machine, where the README and
the card come from the same run. It is the wrong question in CI, because `model_version` is
`f"{date}-{hash}"` by design (D-012): a retrain on any later day produces a different version
string, the README cannot match it, and the step fails no matter how good the model is. It
also printed nothing but "README does not match", so a red build said nothing about the
model - the worst property a check can have.

**What CI actually wants to know after a retrain:** did the numbers move? `--drift` answers
that, and draws three distinctions:

* a **new model version** is expected on every retrain and is ignored;
* a **metric** may move by up to `DRIFT_TOLERANCE` (0.02 absolute), which is slack for a
  different OS and thread count, not for a different model;
* the **test-set fingerprint** must be identical. Every published figure is measured on those
  1,848 rows; if the fingerprint moved, the rows moved, and nothing in the README means what
  it says. This is the one comparison with no tolerance at all.

Verified against three hand-built cards before trusting it: a CI-shaped retrain (new date,
last-decimal jitter) passes; a model whose Capture@20% fell to 38.0% fails and names the
number; a changed fingerprint fails and says why. `tests/test_publish_results.py` holds
fourteen cases, and writing them found a real bug - the first version read the digits inside
the fingerprint as measurements.

The artifact upload is now `if: always()`. The card is most worth having on the run where
something disagreed, and an artifact that only appears when everything passed cannot help
diagnose anything.

### D-034 - The prediction log enforces its own constraints, and still never fails a response

**Date** 2026-11-21 - **Status** accepted

docs/06 had specified four `CHECK` constraints on the prediction log since Phase 0, and
`store.py` shipped with none of them. T-703 found the gap while reconciling the two; it was
raised as OQ-13 rather than quietly deleted from the doc, because the doc was right.

They are now implemented: `score` between 0 and 100, `probability` between 0 and 1, `grade`
in `('A','B','C')`, `converted` in `(0,1)`.

The interesting part is not the constraints, it is the tension they create. The log write
happens on the request path. A constraint violation that propagated would mean a caller
loses their score because the *audit trail* objected - exactly backwards. So the rule from
docs/07 is now load-bearing rather than incidental: **a failed log write returns `None` and
is never raised.** `log_prediction` already caught `sqlite3.Error`, and `IntegrityError` is a
subclass of it, so the guarantee held the moment the constraints went in; the test suite now
pins it instead of leaving it to inheritance.

Two things did have to change:

* **`log_batch` guards row by row**, not once around the whole loop. Before the constraints,
  a write error was almost always fatal to the connection anyway; now a single malformed
  score is a recoverable, local event, and discarding 999 good rows of logging with it would
  be a poor trade.
* **An older log file announces itself.** SQLite has no `ALTER TABLE ... ADD CONSTRAINT`, and
  `CREATE TABLE IF NOT EXISTS` does nothing to a table that already exists, so a log created
  before today keeps the unconstrained schema forever. `PredictionLog` checks `sqlite_master`
  on open and warns. The log is git-ignored and disposable - deleting the file is the whole
  migration - but silently offering weaker guarantees than the docs claim is the failure
  mode this project keeps trying to design out.

Verified by seven tests: four impossible rows refused, a refused row returning `None` rather
than raising, one bad row in a batch costing one row, a legacy file warning, and - the one
that states the policy - **a `/score` request still returning 200 when the log cannot write
at all.**

### D-035 - A light theme with no pinned theme is a dark-mode bug waiting to happen

**Date** 2026-11-21 - **Status** accepted

The owner opened the dashboard and could barely read it. The page rendered: sidebar, cards,
buttons, all present - and the body text was invisible.

The cause is a split between two sources of colour. The stylesheet painted a light surface,
because docs/08 and the design system specify a light theme: `#F8FAFC` page, `#FFFFFF` cards.
It never stated a **text** colour, so text fell back to Streamlit's own theme - which
resolves from the viewer's operating system. On a dark-mode machine Streamlit supplied
near-white text, and near-white text on a near-white background is a page that technically
works and cannot be read. Nothing in the test suite could see it: `AppTest` checks that
elements render, not that they contrast.

**The fix is at the source, not on top of it.** `.streamlit/config.toml` pins the theme to
the docs/08 palette, so Streamlit's own generated colours and the stylesheet agree by
construction rather than by luck. The stylesheet now also states its text colours explicitly,
as a second layer for the case where the app runs without that file, and the Dockerfile
copies `.streamlit/` into the image - a reviewer opening the public demo on a dark-mode
laptop is precisely the case that must not break.

**A second bug fell out of looking.** The grade chips were green, brown and grey. docs/08
specifies blue, amber and muted, and it argues the case rather than just stating it: grade A
is **not** "success green", because the lead is *likely, not won*, and C is **never red**,
because a C lead is *deprioritised, not an error*. The code had quietly overruled the one
design decision the document bothered to justify. Chips now carry their own foreground colour
too, since a background without a matching foreground is the same class of bug as the one
above.

Icons and motion were added in the same pass, on the owner's request, under the constraints
already in docs/08: every page is still named in words so no icon carries meaning alone
(WCAG 1.4.1), and all animation is a single 0.28s entrance plus a hover lift, wrapped in
`prefers-reduced-motion`.

**The icons are Material Symbols, not emoji** - a correction made mid-pass, after the UI
guidance named emoji-as-icons an anti-pattern and the owner said the same thing in plainer
words. The reason holds up: an emoji is a font-dependent picture of a thing, sized and
coloured by the viewer's platform rather than by this design system, so it renders
differently on every machine - the same class of problem as the theme bug above, where the
viewer's environment decided what the page looked like. A Material Symbol inherits the
surrounding text colour and weight, and Streamlit ships the font itself, so there is no CDN
and no new dependency. Three tests hold the line: no emoji in `dashboard/`, every icon name
checked against Streamlit's bundled set (a misspelt one renders as literal
`:material/whatever:` text), and every page still named in words.

Seven tests now cover what no screenshot would have caught twice: the theme is pinned, the
stylesheet states a colour rather than inheriting one, the grade backgrounds are the
documented ones, no grade is red, every chip sets a foreground, and reduced motion is
honoured.

### D-036 - The landing state is a dashboard, not a prompt

**Date** 2026-11-21 - **Status** accepted

With the contrast bug fixed (D-035) the page was readable, and the owner's reaction to it was
still correct: it did not look like a dashboard. The reason was structural rather than
decorative. **Rank leads** opened with a title, a caption, an upload box and two paragraphs
about the upload box. Everything on the first screen was an instruction. Nothing on it was
data. That is the first thing anyone opening the public demo link will see, and it says
nothing about whether the model is worth using.

The UI guidance names the pattern this page should be following - *Data-Dense Dashboard*:
"multiple charts/widgets, KPI cards, minimal padding, maximum data visibility". Usefully, the
same lookup returned the palette and type pairing already in docs/08, which means the design
system was never the problem. The composition was.

The landing state now carries, above the uploader:

* **four KPI cards** - capture @ top 20%, ROC-AUC, Brier, the grade A cut-off;
* **the comparison chart** - this model against every baseline `/model-info` reports, on the
  headline metric. One bar is a number; the comparison is the project's actual claim, and it
  is the one chart that makes the 44.1% mean something.

Both read from `/model-info`, which reads the model card, so every figure moves when the
model does and none of it is typed into the UI - the same rule the README's generated blocks
follow (T-407).

Details worth keeping: the shipping bar is the only one in the primary colour *and* the only
one labelled "This model", so colour is never the sole encoding; values are written at the
end of each bar rather than left to a gridline, per docs/08; a baseline missing the headline
metric is dropped rather than plotted as zero, because a missing number is not a zero and
plotting it would invent a comparison. `capture_frame()` is separated from the chart so that
rule is testable without rendering anything.

Six tests cover the new state, including the two that state the intent: the landing screen
shows the model's numbers before asking for a file, and the chart always has something to
compare against.

### D-037 - The design system had component specs; the stylesheet had never implemented them

**Date** 2026-11-21 - **Status** accepted

The owner's complaint was that the UI "is not according to design - no button sizing, no
alignment". Checking rather than arguing: `design-system/lead-scoring-pipeline/MASTER.md`
specifies a spacing scale, a shadow scale, and component rules for buttons, cards and inputs.
The dashboard's stylesheet contained **no button rule, no input rule and no spacing tokens at
all**. Every control was whatever Streamlit shipped by default. The design system was not
being violated so much as never applied.

What the page now takes from MASTER.md rather than from a number typed into a rule:

* **Spacing and radius as CSS variables** on `:root`, so "more room here" is a token change.
  Typed-in numbers are how a stylesheet drifts from its design system without anyone
  deciding to.
* **Buttons.** One filled accent call to action per view, outlined primary for secondary
  actions, 12/24 padding, 8px radius, a 1px lift on hover and a press state. `min-height:
  44px`: the web floor is 24px, but 44 is the figure that holds on a phone and a trackpad
  alike, and these are the only way through the page.
* **Cards.** 12px radius, the shadow scale, a 2px hover lift, and - the detail that was
  making the KPI row read as unfinished - a shared height, so four cards holding numbers of
  different lengths have one bottom edge.
* **Inputs.** 16px text, because anything smaller makes iOS Safari zoom the page on focus;
  focus ring in primary with a 3px halo.
* **Focus is restyled, never removed.** Priority 1 of the UI guidance and the only thing
  making the page keyboard-usable.

One layout bug went with it: the sample-download button was stretched to its full column, so
it sat on a different baseline from the text beside it and read as a banner rather than a
control. A button is sized by its label.

**Carrying the pass through the other two pages turned up a correctness bug, not a styling
one.** The model card's baseline table formatted Capture@20% with `"%.1f%%"`, which appends a
per-cent sign without scaling the value. The API returns a fraction, so **0.441 rendered as
"0.4%"** - the headline number of the entire project, shown two orders of magnitude wrong, on
the one page whose whole job is to report the model honestly. Nobody caught it because the
number looked plausible as a formatting quirk rather than as a falsehood. Values are scaled
before they reach the column format, and a test now asserts the shipped model's capture lands
between 40 and 50 rather than near zero.

The rest of that pass: grade bands became three cards showing their actual score ranges
instead of a three-row table; the baseline comparison chart from the landing page is reused
here, so the project's one claim is told the same way in both places; a single lead's score
now carries a meter showing where it sits between the grade cut-offs, because a bare 62 does
not tell a reader whether 62 is good; and reasons carry their direction in the arrow *and*
the edge colour, never colour alone.

Band labels are real `st.subheader` headings rather than styled `<div>`s. A div looks
identical and throws away the heading outline a screen reader navigates by - the same mistake
made once with the page title earlier in the day, caught both times by a render test that
reads the real element.

### D-038 - The demo surface is a Next.js app; Streamlit is removed

**Date** 2026-11-27 - **Status** accepted

The owner's reason, in his words: Streamlit "is not helpful in my learning", and the point of
the portfolio is "making an AI pipeline and integrating that in a real application". Both
halves of that are fair. A Streamlit app is a Python script that renders widgets; it teaches
very little about how a model is actually served to a product, and it looks like what it is.

**This was a client swap, not a rewrite.** `src/leadscore/` changed in exactly one way: the
API now sets CORS headers. Everything else - the schema, the training lane, the gate, the
explanations, the 259 remaining tests - was untouched, because the HTTP API was already the
boundary between the pipeline and whatever consumes it. That is the strongest argument for
having drawn that boundary in Phase 5 rather than letting the dashboard reach into the model.

**Removed:** `dashboard/` (app.py, client.py), `tests/test_dashboard.py` (52 tests),
`.streamlit/`, the `streamlit` dependency, the image's `dashboard` and `both` entrypoint
modes, the compose service on 8501, and the CI step that imported Streamlit inside the image.
The lockfile went from 137 packages to 135.

**Added:** `web/` - Next.js 16.4.6, React 19.3, Tailwind 4, TypeScript. Three routes matching
the three pages, each written against the page specs already in
`design-system/lead-scoring-pipeline/pages/`, which turned out to specify layout order,
states and explicit "do not" lists. 34 Vitest tests over the logic that has rules in it - CSV
parsing, what counts as missing, the chart's data.

**What the swap cost, honestly:**

* **CORS now matters.** A browser blocks a cross-origin request the server has not allowed;
  the Streamlit dashboard never hit this because it called the API from the server side.
  `LEADSCORE_CORS_ORIGINS` names allowed origins and is never `*`, which cannot carry
  credentials and advertises the API as open to everything (docs/09). Verified: the app's
  origin is granted, `https://evil.example` gets a 400 and no header.
* **Two deployments instead of one**, on the week of delivery. The Python service is a
  container; the front end is a static Next.js build. They scale and fail independently,
  which is the production shape, and it is also twice the deployment surface.
* **The image got smaller and simpler.** One process, one port, no mode argument. The
  entrypoint now honours `$PORT` first, which Cloud Run injects and which a container that
  ignores is killed for - a bug the old three-mode script would have hidden.
* **The docs describing the Streamlit surface are now describing something that does not
  exist.** docs/04, 05, 08 and 10 are marked at the top rather than silently left wrong; the
  page specs under `design-system/` survive unchanged because the Next.js app was built from
  them and they are still the design of record.

Two bugs were found during the build, both by tooling rather than by eye. The chart palette I
first chose failed the `dataviz` validator on its chroma floor and contrast; the pair docs/08
already specified passes. And a Vitest case caught that I dropped baselines with a missing
metric while defaulting the *shipped* model's to zero - a fabricated number, which is exactly
what the surrounding rule forbids.

### D-039 - The audit pass: `/model-info` tells the truth, and the UI says what it means

**Date** 2026-12-09 - **Status** accepted

Four read-only audits ran in parallel over the pipeline, the API, the front end and the docs.
The ML core came out sound - leakage clean on the fitted artifact rather than on a list in
config, the test set opened once, byte-identical determinism across separate processes, SHAP
signs pinned to the model's log-odds margin, every published metric recomputed from
`model.joblib` and matched to 2.4e-07. What was wrong was everything around it.

**The owner's complaint was the correct diagnosis.** His words: a non-technical person cannot
use this, and "capture %" is unexplainable in the UI and in the working flow. Both were true
and the cause was mechanical, not cosmetic: the model card has carried a plain-English
sentence since Phase 4 - `headline.says`, "calling the top 20% of scored leads reaches 44.1%
of all conversions" - and `/model-info` did not expose it. The pipeline wrote the sentence and
the API threw it away, so the UI had nothing to show but four unexplained decimals.

**One endpoint was upstream of four blockers.** `/model-info` did three things wrong:

* **It zero-filled.** `float(shipped.get(key, 0.0))` meant a metric absent from the card
  arrived in the browser as the number `0`. Every `typeof value === "number"` guard in the
  front end was therefore unreachable, including the one `CaptureChart` documents in a comment
  and the six tests written to defend it. An unmeasured metric would have rendered as a
  published `0.000`. Metrics are now `float | None` and the type is optional *and* nullable on
  the TypeScript side, so one guard covers both.
* **It dropped the leakage row.** `baselines` was built from `one_rule` and
  `logistic_regression` by name. The card has had all five rows all along, and the page spec
  says "no hiding the leakage row" in as many words, so the single comparison this project
  exists to make - +0.12 ROC-AUC from columns a rep fills in after contact - had never reached
  a screen. Every measured approach is served now, labelled by key. It appears on the model
  card's table, captioned, and is deliberately kept **out** of the headline bar chart, where
  it would otherwise be drawn as the winner.
* **It dropped `decile_lift`**, which is the cumulative gain curve the model card page has
  required as its section 4 since the design system was written. The curve could not be built
  because its data was not served. It is served, and drawn, with the 20% mark annotated.

**Two bugs in the pipeline, both found by running rather than reading.**

* **A failed quality gate corrupted what the API serves.** `write_model_card` ran
  unconditionally while only `save_model_bundle` was gated, and `load_service` prefers the
  card on disk over the one inside the bundle. So a failed run left a new card beside the
  previous run's model, and the service then reported the unshipped model's version, grade
  cut-offs and metrics while serving the old model's probabilities. Nothing read
  `quality_gate.passed`. The card is now written to `models/` only on a pass, and to
  `reports/model_card_rejected.json` on a failure, so the evidence survives where the serving
  lane cannot see it. `test_a_failing_gate_leaves_no_card_where_the_api_reads_it` pins it.
  Worth recording that three smoke tests were green only because of this bug: they read
  `outcome["card_path"]` on a fixture whose model has always failed the gate.
* **The test-set fingerprint could not detect a changed dataset.** It hashed
  `sorted(index.to_list())` - the CSV's `RangeIndex`, i.e. row numbers. The audit zeroed every
  `Total Time Spent on Website`, faked every `Lead Origin` and replaced every `Prospect ID`,
  and the fingerprint stayed `e30abe9c3fe596c1` through all three, while CI treats an exact
  match as proof that "the held-out rows did not move". It now hashes the rendered contents of
  the held-out rows plus their labels: verified to change on all three mutations and on a
  flipped label, and to stay stable under row shuffling and column reordering. The published
  fingerprint moves from `e30abe9c3fe596c1` to `96bd2303a5905bf5` as a result - a changed
  hash here means the check started working, not that the data changed.

**One gate check added, and it is a documented requirement rather than a new policy.** Brier
was held to an absolute ceiling of 0.18 and to nothing else, so a candidate at 0.175 passed
while being far worse than logistic regression's 0.152 at the one thing Brier measures.
docs/02 FR-10 has always asked for the comparison. `beats the linear baseline on Brier` now
mirrors the ROC-AUC check against the same baseline. It passes on the real data (0.142 vs
0.1521) and on the synthetic fixture (0.1522 vs 0.166), so it changed no verdict - the gate
is six checks now, not five.

**The README was telling two lies a reader would catch first.** It printed `"score": 92` under
the words "a real response from a real run"; the model returns **87** for that exact payload,
with the reasons in a different order. It also claimed a bare lead scores "4, grade C" when it
scores **31, grade B**. And `make lock` was documented as raw `pip freeze`, which is precisely
the bug D-031 exists about - following the README's own "tested path" reintroduces the
`pywin32` line that breaks the Linux CI install. Node was never listed as a prerequisite,
two sections above `npm install`.

**CLAUDE.md had two false rules**, which matters more than a doc being stale because it is the
file every session reads first: "Python 3.12. Dependencies managed with `uv`" (it is 3.11
everywhere, with pip and venv per OQ-2) and "Scores come from calibrated probabilities" (the
card has said `method: "none"` since D-020). Corrected in place, with the correction dated so
the history is legible. No rule was changed - the git policy, the leakage rule and the commit
format are untouched.

**`deploy/cloudrun/DEPLOY.md` was Streamlit fiction and it is the next task's instructions.**
It set `LEADSCORE_MODE=both`, a variable read nowhere in the repo and silently dropped by
`Settings(extra="ignore")`; verified the deploy by curling `/_stcore/health`; told the reader
to check that "three pages load"; and asserted there is no public `/docs` when `/docs` would
be the only thing there. Rewritten against the single-process image, with
`LEADSCORE_CORS_ORIGINS` - the one setting every deployment must change - documented in its
place.

**And the build contexts had not noticed `web/` exists.** Neither `.gcloudignore` nor
`.dockerignore` excluded it, so `gcloud builds submit` would have uploaded 778 MB of
reproducible Node output (`node_modules` 588 MB, `.next` 190 MB) on every deploy. Both files
predate `web/` by eight days; D-038 did not revisit them.

**The plain-language pass**, which is what the owner actually asked for. Sixteen terms on
screen had no explanation anywhere: `capture @ top 20%`, ROC-AUC, PR-AUC, Brier, probability
as a bare `0.761`, held-out, admissible, "API up", `C | B 26`, and thirteen `snake_case`
column names on the page that asks a non-technical reader to prepare a file. The worst single
instance: `.venv\Scripts\python -m uvicorn ...` was the body of the primary error screen on
all three pages, so a reader whose first click found a cold service was shown a Python
invocation. Now: the card's own headline sentence leads `/rank`; every metric carries its
meaning in an adjacent line rather than a tooltip (which does not exist on touch); the
`probability` column reads "chance of converting" as a percentage; business labels lead and
identifiers follow, from one shared table in `web/lib/labels.ts`; the score scale reads "76
and up is grade A, call first" instead of pipe-delimited boundaries; the sidebar says "Scoring
service ready"; and the uvicorn command is behind `NODE_ENV === "development"`, with a **Try
again** button in its place.

**Honest residue.** `/try`'s invented 80/50 grade cut-offs are gone - they were wrong by 4 and
24 points against the real 76/26 and contradicted the grade arriving from `/score` - and
`Service.cutoffs` now raises rather than defaulting, matching what `load_service` already did
four lines away. Three of the model card page's eight specified sections are still missing
(reliability curve, score distribution, feature importance); feature importance additionally
needs training-side work, because the card carries no importance block at all. Those are
scoped, not done. *(Built the same day — D-040.)*

### D-040 - The model card measures its own honesty, and the last three sections are built

**Date:** 2026-12-09
**Status:** Accepted
**Supersedes nothing.** Completes the three sections D-039 left scoped.

`pages/model-card.md` has specified eight sections since the design system was generated.
Five were built. The three that were not are the three that need the training run to measure
something it was not measuring: a reliability curve, a score distribution split by outcome,
and feature importance. A chart cannot be added to the front end for data the card does not
carry, so this is a pipeline change first and a UI change second.

**What the training run now measures.** `evaluate.py` gained `score_distribution()` and
`feature_importance()`, and `build_model_card()` gained the three blocks. `reliability` was
already computed and already in the card; it had never been served.

- **`feature_importance` is mean absolute SHAP per source column, not LightGBM's importance.**
  `feature_importances_` would have been one line and would have answered a different
  question: it counts splits or sums gain, and a column can be split on constantly while
  moving few predictions. SHAP values are in the units of the model's output, which is what
  "leans on" means to a reader. The absolute value is taken **before** grouping the one-hot
  columns back to their source column. Signed values are correct per lead - that is what
  `/try`'s reason strings use - but they cancel across leads, and a column that pushes half
  the leads up and half down would rank as unimportant while doing most of the work. Computed
  on up to 2,000 training rows through the uncalibrated explainer twin (D-021), so the figure
  describes the model that produced the reasons, and the shares sum to 1.0 by construction.
  Result on the real data: time on website 29.0%, what matters most 17.0%, lead origin 13.3%,
  occupation 10.4%, specialisation 7.4%, do-not-email 5.3%.
- **`score_distribution` stores counts and shares per band, and the UI plots the shares.** The
  test set is not half and half, so plotting counts would draw the lost leads as a mountain
  and the converted ones as a hill, and the separation - the only thing the figure exists to
  show - would be invisible. 20 bands; the lowest holds 7 converted against 117 lost, the
  highest 127 against 6.
- **`reliability` is the evidence behind `calibration: "none"`.** D-020 declined all three
  calibrators on out-of-fold Brier. A reader is entitled to see why that was allowed rather
  than take it on trust, and the curve is the reason: all ten bins are populated and track
  closely (0.153 promised against 0.151 observed at the low end, 0.953 against 0.937 at the
  high end), with the worst bin out by 8 points. An empty bin serialises as `null`, never
  `NaN`, which is not valid JSON and which `json.dumps` emits unquoted.

**Grouped bars, not overlaid ones - a deliberate departure from the page spec.** The spec says
"two overlaid histograms". Overlaid translucent fills hide the shorter series wherever the two
meet, and the blend in the overlap is a third colour that means nothing - and the overlap is
the most interesting part of this particular figure, because it is the band of leads no score
can settle. Grouped bars with a 2px surface gap keep both series legible at every band and
keep each colour the colour it was validated as. Recorded here rather than left as a silent
difference between the spec and the code.

**Every figure carries its numbers as text.** The page spec requires it, and each of the three
new figures ships an `sr-only` table of its own data underneath. The reliability curve keeps
equal axes on a 0-1 range, also per spec: an unequal axis would flatter or exaggerate the gap
from the diagonal, which on a chart about the model's honesty would be its own dishonesty.

**The palette validator could not be run this session** - the `dataviz` skill's `scripts/`
directory was empty. The two-series pair is the one already validated for `CaptureChart`
(ΔE 32.5 protan, 40.8 normal vision, chroma floor and 3:1 contrast all passing), and identity
never rests on colour: both series are named in the legend, in the tooltip and in the table.

**docs/07 was wrong in five places, all verified against the running service before changing a
word.** The `/model-info` example was three sections and two fields behind. `/health` was
documented as returning `503` when the model is unusable; no code path returns `503`, because
the app refuses to start without a model. The error table listed `400 bad_request` for
malformed JSON; FastAPI raises `RequestValidationError` for an unparseable body and the
service answers `422`. The same table listed `503 model_unavailable`, for the same reason as
above. And the `/score/batch` example omitted `lead_origin`, so the documented request would
have been rejected with `422` - checked by sending it.

**Verified by running:** `ruff check src` clean; **260 Python tests pass**; **58 web tests
pass** (42 before, 16 added for the three new data rules); `tsc --noEmit` clean; `eslint`
clean; `next build` compiles and prerenders all five routes; a retrain produced identical
metrics to four decimal places and a passing gate; `/model-info` serves all three blocks as
valid JSON through a live server, and `/model` answers `200` with all three section headings
present in the shipped bundle. **Not verified:** nothing in this session had a browser or a
DOM test runner, so the three charts have not been looked at rendered - the data rules behind
them are unit-tested and were additionally run against the real model card, but the pixels
are unseen.

### D-041 - P1 ships as a repository that runs locally, with no hosted demo

**Date:** 2026-12-13
**Status:** Accepted, by the owner
**Closes:** T-604. Takes T-605's demo GIF with it. Unblocks T-704.

**The decision.** There is no public demo URL and there will not be one in P1. The CV links
the repository. The quickstart in the README is the demo, and CI is what makes it a tested
claim rather than an invitation.

**Why.** The project had one standing constraint from the owner - *"we keep a project free of
cost like no paid anything"* - and every remaining host wants a card on file. Hugging Face
made its Docker SDK PRO-only in July 2026 (D-029). Cloud Run requires a billing account to be
attached even for usage that stays inside the free tier. Render's free web services sleep and
its paid tier starts at a card. A 1.2 GB image carrying LightGBM, SHAP and matplotlib is not
something the remaining free tiers want to run.

So the choice was: attach a card, or make the repository stand on its own. The owner chose the
repository.

**What this is not.** It is not an engineering gap dressed up as a decision, and the
difference is checkable:

- the image builds, starts and **scores a lead** on a clean Linux runner on every push;
- it honours an injected `PORT`, which is the Cloud Run contract - verified in CI with
  `PORT=8080`, and locally with `PORT=8090` winning over `LEADSCORE_API_PORT=8000`;
- `.gcloudignore` uploads `models/` while excluding the dataset, the prediction log and every
  secret - the trap that would have produced a container that builds and dies at startup;
- `LEADSCORE_CORS_ORIGINS` is documented as the one setting a deploy must change;
- `deploy/cloudrun/DEPLOY.md` is written against the real single-process image.

Nothing in the code assumes localhost. Pointing it at a host is an afternoon's work the day a
card exists, and the roadmap says to reopen T-604 then rather than treating it as abandoned.

**What replaces the GIF.** The GIF was specified to record the deployed demo. With no deploy
it has nothing to record, so the demo is: the README's five-minute quickstart, the model card
page serving eight sections of real measurements, and the 90-second live demo script in
`docs/15_CODE_WALKTHROUGH.md` for presenting it in an interview.

**The cost, stated plainly.** A reviewer who will not clone a repository sees nothing. That is
a real loss and it is the price of the constraint. What it buys: a project with no running
bill, no key to rotate, no free tier to expire, and nothing that stops working in six months
while it sits on a CV - which is the failure mode of most portfolio demo links.

**T-701 is now the project's most important open task.** With no hosted demo, the README is
the demo, and a stranger failing at step three is the worst thing that can happen to it.

### D-042 - The batch path explains once per frame, not once per lead

**Date:** 2026-12-14
**Status:** Accepted
**Found by:** measuring NFR-2 for the first time, during the doc reconciliation (T-703).

**The bug.** `/score/batch` built its reasons with `service.explainer.reasons(frame.iloc[[index]])`
inside a list comprehension over the leads - one SHAP call per row. For 1,000 leads that is a
thousand `TreeExplainer` invocations on one row each, paying the per-call overhead a thousand
times for arithmetic that batches perfectly.

**Measured against the real model, not estimated:**

| | before | after |
| --- | ---: | ---: |
| 1,000 leads through `/score/batch` | **32.46 s** | **4.12 s** |
| NFR-2's target | 10 s | 10 s |
| verdict | **fails by 3.2x** | passes |

**The fix.** `Explainer._shap_matrix()` runs one `shap_values` call for the whole transformed
frame and returns `(rows, features)`; `contributions_frame()` and `reasons_frame()` slice it per
row. `contributions()` and `reasons()` keep their single-lead signatures and now delegate, so
nothing that used them changed. `explain_frame()` stopped looping.

**Why this was safe, and how that was checked rather than assumed.** TreeExplainer attributes
each row independently, so a batch gives identical values to the same rows explained one at a
time. Two checks:

1. 60 deliberately varied leads were scored through the running API before the change and again
   after it, and compared on every field - score, probability, grade, and all three reasons
   including their order. **Zero differences.**
2. `test_a_batch_explains_each_lead_exactly_as_a_single_call_would` asserts exact equality
   between `contributions_frame` and per-row `contributions`, and between `reasons_frame` and
   per-row `reasons`. If that independence ever stops holding, the symptom would be wrong
   reasons on a batch and right ones on a single score - close to undebuggable from a bug
   report, which is why it is pinned.

An empty frame is also guarded: it returns `[]` instead of handing SHAP a zero-row matrix,
because this is the request path and a `ValueError` there would be a 500 on a valid-looking call.

**NFR-7 was measured in the same pass and passes:** `reasons()` costs 36.7 ms for one lead,
against 33.0 ms for the prediction alone, and 1.94 ms per lead inside a batch. The target is
100 ms.

**The real lesson is about the docs, not the loop.** NFR-2 was written in Phase 0 with "how it
is verified: integration test with a 1,000-row fixture" beside it, and no such test was ever
written. The requirement was in the table for a month, read many times, and false the whole
time. A target with a verification method named beside it reads as verified - which is exactly
why T-703 now checks every "how it is verified" cell against something that runs.

### D-043 - The test-set fingerprint is rendered with LF, not the platform newline

**Date:** 2026-12-15
**Status:** Accepted
**Found by:** CI run #26, once the `KAGGLE_API_TOKEN` secret let the `model` job reach the end.

**What happened.** Every step of the retrain passed - the dataset downloaded, the contract held,
the quality gate passed - and the last step, `publish_results.py --drift`, failed with one
difference: `96bd2303a5905bf5` -> `7300eedd45aa72f5`, the hash that identifies the held-out
rows. CI reads that as "the test set moved", which is the one thing it must never tolerate.

**The test set had not moved.** The data was ruled out first: the dataset was re-downloaded from
Kaggle and hashed against the local copy - `1426dffd...`, identical, byte for byte. The library
versions were ruled out next: pandas 3.1.1, numpy 2.4.6, scikit-learn 1.9.1 and lightgbm 4.7.0
installed locally, matching `requirements.lock` exactly. Then the split was recomputed locally
and still produced `96bd2303a5905bf5`.

**The cause is one default.** `fingerprint()` hashes the held-out rows rendered by
`DataFrame.to_csv()`, and `to_csv` follows `os.linesep` unless told otherwise - CRLF on
Windows, LF on Linux. Rendering the same rows both ways settles it:

| rendering | hash |
| --- | --- |
| default on Windows | `96bd2303a5905bf5` |
| forced CRLF | `96bd2303a5905bf5` |
| forced LF | `7300eedd45aa72f5` |

The forced-LF hash is exactly what the Linux runner produced. Same rows, same values, two
hashes.

**Why 2026-11-21 passed and this did not.** Run #4 compared fingerprints across Windows and
Linux and matched - but `fingerprint()` hashed `sorted(index.to_list())` then, which is row
numbers, and is platform-independent precisely because it hashes almost nothing. D-039 replaced
it with content hashing after an audit zeroed a whole column without moving the hash. That
change fixed a real weakness and introduced this one, and no test covered the new failure mode.

**The fix.** `lineterminator="\n"` passed explicitly, pinning the rendering to LF everywhere,
plus `test_the_fingerprint_does_not_depend_on_the_platform_newline`, which compares against an
explicitly LF-rendered hash and so fails on any platform if the pin is ever dropped. The
published fingerprint becomes `7300eedd45aa72f5`; the card and README were regenerated from a
local retrain.

**Worth stating plainly, because it is the useful part:** the check whose whole purpose is
proving reproducibility was itself not reproducible across platforms, and it took a real
cross-platform run to find it. Nothing on one machine could have. This is the second time in
this project that running the artifact on a machine that is not the author's bought a fact no
amount of local testing would have - the first was `libgomp1` missing from `python:slim`
(D-032).

### Next decision
---

## Changelog

### 2026-11-13 — Planning (Phase 0)

- Read the owner's P1 design doc, the master roadmap and the real-estate variant from the Claude doc `AI Engineer Portfolio Roadmap — Shah`. Project understanding is built from those three tabs, not invented.
- Read the Vibe Coding Development Guide; adopted its methodology, rejected its stack (D-010).
- Installed the UI/UX Pro Max skill bundle (7 skills) at user level after inspecting it in an isolated directory: MIT, v2.15.0, no hooks, no settings writes, no telemetry; the only outbound calls are opt-in image APIs needing the user's own keys.
- Generated the design system from the skill and persisted `design-system/lead-scoring-pipeline/MASTER.md` (D-011).
- Named the repo `lead-scoring-pipeline`, public (D-012). Renamed the local folder from `lead-scoring-api` to match.
- Wrote `README.md`, `CLAUDE.md`, `.env.example`, `.gitignore` and docs 01–14.
- Created the directory skeleton with placeholders. **No implementation code written** — the owner reads the docs first, then coding starts phase by phase.
- Recorded the toolchain gap (no `uv`, no Docker, no `gh`; Python 3.11 not 3.12) as D-013 and OQ-2/3/4/11. Phase 1 is `Blocked` on it in doc 11.

**Corrections made during the session, recorded so they are not repeated:** the project was initially framed as an app (corrected to a pipeline, D-001) and initially scaffolded as `lead-scoring-api` (renamed, D-012).

### 2026-11-13 (later the same day) — readability fix and capacity change

- **Fixed a real formatting bug:** 145 table rows across docs 08, 09, 10, 12, 13 and the three
  design-system page files were missing their leading `|`, so markdown renderers showed them as
  broken paragraphs instead of tables. The owner reported the docs as unreadable; this was the cause,
  not the rendering environment. All tables now parse.
- Published a rendered reader for the whole doc set, styled from the project's own generated tokens.
- **Capacity change:** mid-term exams finished. Planning assumption A-12 is resolved — budget 3–4 h a
  day until finals instead of 1.5–2 h. `CLAUDE.md` and doc 11 updated. The dates in doc 11 stand;
  the extra hours go into depth on work already planned, not new scope.

### 2026-11-13 (evening) — Phase 1: foundation

Verified by running, not by inspection: `ruff check` clean, **32 tests passing**.

- `pyproject.toml`: full dependency set declared, ruff and pytest configured, `pythonpath = ["src"]`
  so the suite runs without installing the package.
- `src/leadscore/config.py`: paths, seed, split, CV, tuning budget, gate floors, grade policy and
  API limits as a frozen `pydantic-settings` object; the column groups as module constants.
- `tests/test_config.py`: 32 tests. The one that matters asserts no banned column can reach the
  shipping feature set. One test also proves the column groups account for all 37 dataset columns,
  which keeps config and docs/02 from drifting apart.
- `Makefile` with every target, plus raw commands in the README because `make` is not installed here.
- `.gitattributes` normalising line endings; `git init`, first commit `872d629`, 34 files,
  verified free of data, models, databases and secrets.
- Toolchain settled (D-013): Python 3.11.9, pip + venv, Docker deferred. OQ-2 and OQ-4 resolved.
- Finals confirmed for **2027-01-01**, so the free window effectively ends around 2026-12-20.

**Not done, and why:** T-106 is only half complete — the GitHub repo does not exist yet, so there
is nothing to push to (owner action, OQ-11). T-107 needs the Kaggle download, also owner action.
`make install` (the full ML stack) has never been run; only the Phase 1 subset is installed.

### 2026-11-13 (late) — T-107: the dataset is verified

The real `Leads.csv` is on disk and `scripts/check_data.py` exits 0. **Phase 2 is unblocked.**

- 9,240 rows x 37 columns, `Converted` rate **0.3854** against an expected 0.3854 — drift 0.0000.
- Every column named in `config.py` exists in the file, so the column groups and the upload agree.
- Source: the Kaggle archive also ships `Leads Data Dictionary.xlsx`, kept beside the CSV in
  `data/raw/` (git-ignored with it).

**Two corrections came out of the check, both in the docs rather than the data:**

1. The checker counted `Select` as missing for every column, while docs/02 quoted blank-only rates
   for most and blank-plus-`Select` for two. That mismatch raised a false warning on
   `Specialization`. The checker now tracks both bases and compares each against the one docs/02
   states; docs/02 carries the full table.
2. **`City` is 39.7% effectively missing** (15.4% blank plus 24.3% `Select`) and was not in the
   original figures at all — emptier than `Specialization`. It is an admissible feature, so T-201
   decides whether it earns its place.

### 2026-11-13 — T-201: EDA, and three findings that change the plan

`scripts/eda.py` writes `reports/01_eda.md` and four figures. Run on the real file.

**1. All 12 ad and opt-in flags are near-constant.** One value covers at least 95% of rows in
every one of them, so none can discriminate. docs/02 said "check first"; the answer is drop all
12. The admissible feature list falls from 27 columns to 15.

**2. Time on website is U-shaped, not rising.** Leads with no recorded visit convert at 42.0%,
*above* the 38.5% average; among leads that did browse, conversion bottoms out near 13% in the
1–84 second band and climbs to ~71% above 784 seconds. Two consequences: the one-rule baseline
(sort by time on site) ranks the zero-time group last even though it converts above average, so
it is a weaker bar than it looked; and logistic regression cannot fit a U-shape in a raw numeric
feature, so it needs the column binned or a zero indicator, while LightGBM handles it natively.
That may turn out to be most of the gap between them (T-304).

**3. `Lead Origin = Lead Add Form` converts at 92.5% across 718 leads.** A level that almost
always converts usually means the row was created *because* something already happened. T-203
has to decide whether it is a record-keeping artefact. Flagged, not dropped.

Also: the chart palette was validated rather than eyeballed, which rejected the UI primary for
data marks (D-014), and the analysis ships as markdown instead of notebooks (D-015).

**Not done:** T-202 (pandera schema) and T-203 (the leakage audit itself) are next.

### 2026-11-17 — Phase 2 complete: the data contract and the leakage audit

**T-202, the contract.** `src/leadscore/schema.py` enforces four things before any model sees
a row: every column config names is present; no column is unclassified; types and ranges hold;
shape and target rate are sane (a warning, not a failure). 20 tests, and the real file
validates clean. Two bugs were found and fixed while writing it — pandas 3 gives text columns
the `str` dtype rather than `object`, so the `Select` normalisation silently skipped every
column until the check was rewritten.

**T-203 and T-204, the audit.** `reports/02_leakage_audit.md` carries a yes/no decision with a
reason for all 37 columns, and measures what the banned columns are worth:

| Feature set | Columns | CV ROC-AUC |
| --- | ---: | ---: |
| Shipping (admissible only) | 13 | **0.866** |
| + activity columns | 15 | 0.897 |
| + sales-filled (leaks) | 21 | 0.982 |

**The leakage gap is +0.117 ROC-AUC.** A per-column univariate model makes the case visually:
`Tags` alone scores **0.921** — nearly the whole leaking model from one field a rep types after
calling. `Lead Quality` alone scores 0.800.

**T-205, frozen.** The shipping set is 13 columns, enforced by tests rather than convention.
Out: 12 near-constant flags (reports/01), 2 activity columns (D-016), 6 sales-filled, 1 sparse,
2 identifiers.

**What this means for the rest of the project:** the honest bar for LightGBM to beat is 0.866,
not 0.98. Any public notebook on this dataset reporting ~0.98 is scoring leads with information
that does not exist when a lead arrives.

### 2026-11-17 — Phase 3: the split, the baselines and the challenger

Verified by running: ruff clean, **81 tests**, selection reproduces on a second run with the
same seed.

| Model | CV ROC-AUC | Std |
| --- | ---: | ---: |
| **LightGBM, Optuna-tuned** | **0.8825** | 0.0045 |
| LightGBM, defaults | 0.8718 | 0.0072 |
| Logistic regression | 0.8679 | 0.0062 |
| One-rule (time on site) | 0.6517 | 0.0116 |
| Random | 0.5000 | 0.0000 |

5-fold stratified CV inside the training split. **The test set was not opened** — 1,848 rows
are held back for Phase 4, and a test spies on what `cross_val_score` actually receives to
prove no held-out index reaches it.

**The margin is the story.** Untuned, LightGBM beat logistic regression by +0.004, which is
inside the fold-to-fold noise and is not a win. Forty Optuna trials moved it to **+0.0146**,
which clears logistic regression's own standard deviation. So the gradient booster earns its
place, but narrowly: a linear model on 13 admissible columns is close to the ceiling this data
supports. Phase 4 decides what ships on calibration and Capture@20% as well, and the README
reports the comparison rather than quietly shipping the more complicated model.

The one-rule baseline lands at 0.6517 — far below both. Sorting a spreadsheet by time on site
really is worse than modelling, which report 01 had cast into doubt when it showed the
relationship was U-shaped.

Two environment problems were found by running rather than planning, both in D-017: MLflow
3.18 refuses the plain file store, and the package needed an editable install before
`python -m leadscore.train` would work at all.

### 2026-11-17 — Guardrails: the three Phase 3 bugs, fixed as classes

Phase 3's bugs had one shape in common: each appeared only when the pipeline actually ran, and
none was visible to `ruff` or to the 81 unit tests. Fixing the three instances was an hour's
work. Fixing the class took the rest of the session, and is what follows.

| Bug | Instance fix | Class fix |
| --- | --- | --- |
| MLflow 3.18 refuses `file:./mlruns` | tracking URI → `sqlite:///mlflow.db` (D-017) | `requirements.lock` pins 111 packages; pyproject floor raised to `mlflow>=3.1`; `doctor.py` writes a probe run to prove the store accepts one (D-019) |
| `python -m leadscore.train` could not import the package | `pip install -e . --no-deps` (D-017) | `doctor.py` checks the import *and* that it resolves to this working tree, and prints the exact install command |
| a bar chart truncated at 0.45 exaggerated a 0.0146 gap | replaced with a dot-and-whisker | `plotting.metric_axis` raises when a truncated axis would hide the chance line (D-018) |

Two more guards came out of the same reasoning:

- **An end-to-end smoke test on synthetic data** (`fixtures.py`, `test_smoke.py`). 300 rows
  built to satisfy the real data contract — all 37 columns, `Select` placeholders, missing
  numerics, near-constant flags, a deliberately leaky `Tags` — run through validate, split,
  cross-validate, track and report in about ten seconds. This is the test that would have
  caught both environment bugs, and it is what CI will run on every push without needing the
  dataset.
- **`reports_dir` is configurable.** `write_report` had the reports path hardcoded from
  `__file__`, so a fixture run would have overwritten `reports/03_model_selection.md` with
  synthetic numbers. Found while writing the smoke test, which is the sort of thing writing a
  smoke test finds. A test now asserts the default is still the real `reports/`, so the guard
  cannot be satisfied by weakening it.
- **And then the same pattern, twice more.** `scripts/eda.py` and
  `scripts/leakage_audit.py` each derived `REPORTS` from `__file__` as well. Nothing had
  gone wrong there yet — no test runs those scripts — but it is the same latent bug, so
  all three now go through `config.resolve()` (T-112), which reads a relative configured
  path against the project root and passes an absolute one through untouched. Verified by
  regenerating reports 01 and 02: both come out byte-identical, so the change moved the
  decision without moving the output.

**One suppression was added and then removed.** The lockfile surfaced an upstream
deprecation (MLflow 3.18's `lazy="noload"` under SQLAlchemy 2.1) and the first fix was a
narrow `ignore` in `filterwarnings`. On 2026-11-18 that was reverted in favour of pinning
`sqlalchemy>=2.0,<2.1`, which removes the condition instead of hiding it. Nothing in the
dependency set needs 2.1. `filterwarnings` is one strict line again — see D-019.

**Verified:** `ruff check src tests scripts` clean; **103 tests pass** (81 + 22) with
nothing silenced; `doctor.py`
exits 0 with two warnings (Streamlit not installed, a Phase 6 dependency — the lockfile
warning is now resolved); the real training run reproduces 0.8825 ± 0.0045 with the chart and
report paths changed.

Nothing about the model changed. No new dependency was added.

### 2026-11-18 — Phase 4: the held-out rows, opened once

The test set was opened for the first and only time. Every number below comes from that one
read of 1,848 leads (fingerprint in the model card), and nothing in Phase 3 chose a model
using any of them.

| Model | ROC-AUC | PR-AUC | Brier | Capture@20% |
| --- | ---: | ---: | ---: | ---: |
| Random baseline | 0.500 | 0.385 | 0.250 | 20.2% |
| One-rule (time on site) | 0.646 | 0.569 | 0.241 | 35.3% |
| Logistic regression | 0.850 | 0.777 | 0.152 | 42.6% |
| **LightGBM (tuned, no calibrator needed)** | **0.865** | **0.805** | **0.142** | **44.1%** |
| LightGBM + sales columns *(leakage, not shippable)* | 0.984 | 0.977 | 0.043 | 51.5% |

**The headline: calling the top 20% of scored leads reaches 44.1% of all conversions.** A
flawless ranking would reach 52.0% at that depth, so the model closes 75% of
the distance between guessing and omniscience. The spreadsheet sort a sales manager already
does reaches 35.3%, which makes the honest size of the win **8.8 percentage points of
captured conversions**, not the 24 points the comparison against random would suggest.

**Four things this phase found that planning had assumed otherwise.**

1. **No calibrator helped** (D-020). The plan, and the README's pre-written table, said
   "LightGBM (calibrated)". Out-of-fold Brier: raw 0.13119, sigmoid 0.13145, isotonic
   0.13195 — differences in the fourth decimal. 500 trees at a learning rate of 0.0107 never
   becomes over-confident enough to need fixing. Nothing was wrapped around the model, and
   the published label now says so.
2. **The one-rule baseline is much weaker on the test set than cross-validation suggested** —
   0.646 ROC-AUC here against 0.6517 in CV, and its capture of 35.3% comes almost entirely
   from the fact that leads with high time-on-site really do convert. Report 01's U-shape
   finding holds: sorting by one column is a real baseline, not a strawman, and beating it by
   8.8 points is the actual claim.
3. **Cross-validation was optimistic by 0.018 ROC-AUC** — 0.8825 in CV, 0.8645 on the
   held-out rows. That gap is the price of tuning 40 Optuna trials against CV, and it is
   exactly why the test set is kept closed until the end. Reporting the CV number as the
   result would have overstated the model.
4. **The leakage gap is enormous and now measured on the same rows** — 0.865 to 0.984
   ROC-AUC, 44.1% to 51.5% capture, from six columns sales fills in after speaking to the
   lead. That row exists in the table to be refused.

**Error analysis (T-406).** Both groups come out of the same single read.

- **Confident and wrong** — 20 leads scored 85–97 that never converted. 13 of 20 arrived
  through `Lead Add Form`, 11 of 20 from `Reference`, and 10 of 20 spent **no time on the
  website at all**. The referral channel converts so well on average that the model scores a
  referred lead in the 90s on channel alone. That is defensible behaviour and a real
  weakness: the model cannot tell an enthusiastic referral from a courtesy one.
- **Missed opportunities** — 20 leads scored 3–7 that converted anyway. 13 of 20 arrived
  through `API`, 9 of 20 came from Olark Chat, and **18 of 20 did not say what they do for a
  living**. These are invisible to the admissible columns: whatever made
  them convert happened in a conversation the model is not allowed to see.

**Grades.** A from score 76, B from 26, C below — cut-offs placed at the configured
percentiles of the out-of-fold validation distribution, stored in the card, and read from
there by the API and dashboard later rather than hardcoded.

**Quality gate: passed, 5 of 5.** Beats the linear baseline (0.865 > 0.850), clears the
ROC-AUC floor (0.80), stays under the Brier ceiling (0.142 ≤ 0.18), beats both the random and
one-rule capture floors, and exposes exactly the 13 admissible source columns with no banned
column among them. A label-shuffled model is rejected by the same function in
`test_model_quality.py`, which is the only way to know the gate works.

**A bug worth recording: a test wrote over the real model card** (D-023). The Phase 4 smoke
test redirected `reports_dir` and `model_path` to a temporary directory but left
`model_card_path` at its default, so a fixture run published synthetic numbers and a stubbed
gate into `models/model_card.json`. Caught by reading the card and seeing a gate check named
"stubbed for this test". The guard test now enumerates every `Path` field on `Settings`
rather than listing them by hand, and the real card's hash is unchanged across a full test
run. Same bug as the hardcoded reports path from the day before, and it survived because the
guard was a hand-written list.

**The README is generated now** (T-407). `scripts/publish_results.py` writes the headline and
the results table from `models/model_card.json`, and `--check` reports drift without editing,
which is what CI will run. The release checklist line "README results table matches the card"
is no longer something a human has to verify by eye.

**Verified:** `ruff check src tests scripts` clean; **192 tests pass**; `scripts/doctor.py`
exits 0; the pipeline run writes `models/model.joblib`, `models/model_card.json`,
`reports/04_evaluation.md` and three figures, and reports `test_set_openings: 1`.

### 2026-11-19 - Phase 5: the API

Five endpoints over the artifact Phase 4 wrote. The service fits nothing: it loads
`models/model.joblib` and `models/model_card.json` once in the lifespan hook, and every
number it serves - the grade cut-offs, the published metrics, the feature list - comes from
that card. Retrain the model and the API's answers change with it, with no code edit.

**Verified against a live server, not only in tests.** `uvicorn` on port 8000, real model
`20261118-6ae06cc8`:

| Request | Result |
| --- | --- |
| Working professional, referral, 1,532 s on site | score **92**, grade **A** |
| Landing page, nothing known, 0 s on site | score **4**, grade **C** |
| `total_visits: -1` | `422`, `{"code": "validation_error", "field": "total_visits"}` |
| `/feedback` for an unscored lead | `404`, `prospect_not_found`, nothing written |
| the same outcome twice | `409`, `already_reported` |
| batch of 3 | 3 results in order, one `request_id` |

The reasons that came back for the first lead were "is working or self-employed, which
converts well", "spent a long time on the website" and "arrived through a channel that
converts well" - which is the error analysis from Phase 4 visible from the outside: the model
leans on the referral channel.

**What was built.** `api/schemas.py` (13 request fields, one per admissible column,
`extra="forbid"`), `api/store.py` (SQLite prediction log, WAL, predictions and feedback in
separate tables), `api/main.py` (the five endpoints, one error shape, no traceback ever
reaches a caller), and `tests/test_api.py` - **37 contract tests** against a fixture-trained
model, so CI holds the API to docs/07 on every push with no dataset.

**Three things worth recording.**

1. **`last_activity` is refused, not ignored** (D-025). docs/07's first draft listed it;
   D-016 had already excluded the activity columns. Accepting a field the model cannot use
   would be a quiet lie at the boundary, so it returns 422 and the doc was corrected.
2. **`httpx` is now `httpx2`** (D-024). Starlette 1.10 moved `TestClient` onto it, and the
   dev extra had been wrong since Phase 1 - invisible until something imported it.
3. **Two deprecated status constants were mine, not upstream's.** `HTTP_422_UNPROCESSABLE_ENTITY`
   and `HTTP_413_REQUEST_ENTITY_TOO_LARGE` are renamed in Starlette 1.10; the codes are
   unchanged. Fixed rather than silenced, because a deprecation in our own code is the kind
   this project's warning filter exists to surface.

**`/feedback` shipped although it is P2 on the cut list.** The cut list exists for when time
is short; the hours were there, and it is the inlet for the retraining loop that P7 depends
on. `live_accuracy()` on the log becomes computable the moment real outcomes arrive.

**Verified:** `ruff check src tests scripts` clean; **229 tests pass** (192 + 37); p95
latency read back from the prediction log is well inside the 300 ms target; the prediction
database is git-ignored and nothing from a run reaches the repo.

### 2026-11-19 - Phase 6: the demo surface, the image and CI

Three of the five tasks are done, one is prepared for the owner, and one waits on it. The
honest shape of that is in the roadmap rather than rounded up.

**T-601, the dashboard - done and verified.** Three pages per docs/04: rank an uploaded CSV
(the default), try one lead, read the model card. The logic sits in `dashboard/client.py` so
it can be tested (D-026) and `app.py` only draws. All three pages were rendered against the
live API through Streamlit's `AppTest` harness with **zero errors and zero warnings**, and
submitting the single-lead form returned a real score with three reasons from the live model.
**37 tests**, which found two bugs before the page was opened: `prospect_id` reported as an
unknown column, and booleans from a foreign CSV (`Yes`, `TRUE`, `0`) not parsing.

**T-602, the image - written, not run here.** Multi-stage, base pinned by a digest resolved
from Docker Hub on the day rather than pasted from memory, non-root uid 10001, `HEALTHCHECK`,
and one image with three modes: `api`, `dashboard`, and `both` for Hugging Face Spaces, which
runs a single container. Docker is not installed on this machine, so this is **untested
locally** and CI is what proves it (D-028).

**T-603, CI - written, not yet green.** Two jobs. `check` runs on every push with no secrets:
doctor, ruff, the full test suite, `docker build`, then it starts the container, polls `/health`, scores
a lead through it, and warns if the image exceeds the 1.5 GB target. `model` runs on `main`
only: downloads the dataset with the owner's Kaggle secrets, retrains, lets the quality gate
decide, and checks the README still matches the card. A failing gate fails the build.

**T-604, the deploy - prepared, needs the owner's account.** Hugging Face Spaces, Docker SDK
(OQ-8 answered). `deploy/huggingface/` holds the Space's README front matter
(`app_port: 8501`) and step-by-step instructions, including the one awkward part: the Space
repo must carry `models/model.joblib`, which the GitHub repo deliberately does not.

**T-605, the README - partly done.** Results table generated from the card, an architecture
diagram showing the two lanes separated by a file, and a *What is not here* section listing
the missing demo URL, the missing GIF and the unverified container. The GIF records the
deployed demo, so it waits on T-604.

**Four open questions closed** by the owner today: OQ-3 (do not install Docker; CI proves
it), OQ-5 (Streamlit stays), OQ-8 (Hugging Face Spaces), OQ-10 (yes, CI retrains on `main`).

**What the owner has to do, and nobody else can:**

1. add `KAGGLE_USERNAME` and `KAGGLE_KEY` as repository secrets, or the `model` job fails
   with a message saying exactly that;
2. follow `deploy/huggingface/DEPLOY.md` to create the Space and get the URL.

**Verified:** `ruff check src tests scripts dashboard` clean; **266 tests pass**; the API and
dashboard ran together locally; `publish_results.py --check` reports no drift; the workflow
YAML parses. Not verified, and said so in three places: the Docker build and the CI run
itself.

### 2026-12-13/14 — Closing P1

The owner's decision: **ship it as a repository that runs locally, link it from the CV, skip
the deploy** (D-041). That reframes what "finished" means, so the closing work was mostly
making the documents true about a project with no demo URL — and the sweep found a live bug.

**The deploy, dropped on purpose.** T-604 closed as *Dropped*, T-605 with it including the
demo GIF, which was specified to record a deploy that will not happen. The README's demo
section now explains the decision in a reviewer's terms rather than apologising for a gap, and
says what it costs: a reviewer who will not clone a repository sees nothing. What it buys: no
bill, no key to rotate, no free tier to expire, and nothing that silently stops working while
the link sits on a CV.

**`LICENSE` added.** MIT. `pyproject.toml` has declared `license = { text = "MIT" }` since
Phase 1 and the README said "MIT (to be added)" — the file simply never existed, which on a
public repository means all rights reserved.

**NFR-2 was false, and the sweep is what found it.** Checking every "how it is verified" cell
in docs/02 against something that actually runs turned up a requirement that had been in the
table for a month with a verification method named beside it and no such test: 1,000 leads
took **32.5 s against a 10 s target**, because `/score/batch` ran the SHAP explainer once per
row. One call per frame: **4.1 s**, byte-identical output across 60 varied leads, pinned by a
test (D-042). **NFR-3** had the same shape of problem — "`make train` twice, metrics compared"
with only the *split* actually checked — and now has a real test, verified to be sensitive to
the seed. **NFR-7** was measured for the first time and passes: 36.7 ms for one lead, 1.94 ms
per lead in a batch, against a 100 ms target.

**Eight documents reconciled (T-703 closed).** docs/06's model-card contract was invented in
advance and never matched the file, and claimed an MLflow file store D-017 retired. docs/09
promised Dependabot or `pip-audit` with neither present — `.github/dependabot.yml` now exists —
and claimed the model file is read-only in the container when it is copied `--chown` to the
runtime user. docs/12 listed `--drift` and `--check` one sentence apart when they contradict,
said "those two secrets" after Kaggle went to one token, and sent the reader to a Streamlit
dashboard on port 8501. docs/08 cited a deleted test file. docs/13 closed A-5, OQ-11 and
noted OQ-1's passed deadline. docs/02's FR-9, docs/05's stack table and tree, docs/03's module
table and docs/01's objectives and user table all still described Streamlit or a dashboard that
was deleted on 2026-11-27.

**One real front-end fix:** `/`'s `redirect()` ran inside a page component, and with
`cacheComponents` on, every prefetch of `/` aborted a prerender and logged "Could not validate
`instant`". Moved into `next.config.ts`, which matches before the filesystem route. Verified on
a clean dev server: zero occurrences, `/` still 307s to `/rank`.

**Verified by running, not asserted:** `ruff check src tests scripts` clean; **264 Python tests
pass** (260 before, +4); **58 front-end tests pass**; `tsc --noEmit` clean; `eslint` clean;
`next build` prerenders all five routes; `scripts/doctor.py` exits 0; `publish_results.py
--check` reports no drift; the README's own `curl` example re-run against the live API returns
the documented 87/grade A with the same three reasons; `pip install --dry-run -e ".[dev]"`
resolves. **Not verified:** the Docker image (no Docker on this machine — CI proves it), the
new CI jobs themselves (only a real run proves those), and the three model-card charts have
never been seen rendered, because no browser or DOM runner was available in these sessions.

**What is left, and both belong to the owner:** the `KAGGLE_API_TOKEN` repository secret, and
**T-701** — one friend running the repo from the README unaided. With no hosted demo, that last
one is the project's most consequential open task.

### 2026-12-15 — The last owner-only step, and one credential cleaned up

`046d8f4` was committed and pushed, which left CI run #26 red: the `model` job stops at
"Download the dataset" when `KAGGLE_API_TOKEN` is unset, and every Dependabot run stayed green
because `model` only fires on a push to `main`. The owner added the secret and re-ran the
failed job.

**A credential from a dropped path was still live.** Looking for the Kaggle token turned up a
Hugging Face **write** token, `lead-scoring-deploy`, left over from the Spaces deploy abandoned
on 2026-11-19 (D-029). Nothing in the repository referenced it, no doc listed it, and the git
history sweep (T-702) could not have found it because it was never in the repository — it only
ever existed in Hugging Face's own account settings. It was revoked on 2026-12-15. The lesson is
in `docs/09`: revoke a path's credentials when the path is dropped, not when one happens to
surface. `docs/09` also lost its claim that host configuration lives in a platform secret store;
with no host, the Kaggle token is the project's only secret.

**Also checked, because the owner asked whether any of this costs money:** GitHub Actions on
public repositories with standard runners is free with no minute cap, and GitHub's own 2026
pricing change does not touch public repositories. Repository secrets are free on every plan.
The widely-quoted "2,000 minutes" figure is stale — the Free-plan allowance for *private*
repositories is now stated as $12/month of included compute. Nothing in P1 costs anything,
which is what D-041 set out to guarantee.

### Next entry

P2. P1 is closed.
