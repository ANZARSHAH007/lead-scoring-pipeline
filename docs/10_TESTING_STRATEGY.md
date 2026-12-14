# 10 — Testing Strategy

> **Note, 2026-11-27 (D-038):** where this document says *Streamlit*, the surface is now the Next.js app in `web/`. The flows, states, colours and rules below are unchanged and were what the new front end was built from — only the technology named is different. Sections that describe Streamlit mechanics specifically are stale and marked as such in docs/11.


The thing that separates this repo from a notebook is that **CI can fail it**. Two kinds of failure matter: the code broke, or the model got worse. Both must be automatic.

## Layers

| Layer | Tool | Runs on | Needs the dataset? | Gate |
| --- | --- | --- | --- | --- |
| Lint / format | `ruff` | every push | no | blocking |
| Unit — config | `pytest` | every push | no | blocking |
| Unit — schema | `pytest` | every push | no (synthetic frames) | blocking |
| Unit — features | `pytest` | every push | no (small fixture) | blocking |
| Contract — API | `pytest` + `TestClient` | every push | no (fixture model) | blocking |
| Model quality gate | `pytest` | main branch, after a retrain | **yes** | blocking |
| Docker smoke | `docker build`, run the image, poll `/health`, **score a lead through it**, and poll again with `PORT` injected | every push | no | blocking |
| Front end | `eslint`, `tsc --noEmit`, `vitest` (58 tests), `next build` | every push | no | blocking |
| Reproducibility | `run_selection` twice on the fixture, same seed → **identical** metrics | every push, in `pytest` | fixture only | blocking |
| Manual acceptance | a human | before delivery | yes | blocking |

**Fixtures, not the real CSV, for everything but the quality gate.** A ~200-row fixture with the same columns and a deliberately learnable signal, plus a tiny fixture model, keeps the suite under a minute and lets CI run without a Kaggle token on pull requests.

**Built 2026-11-17: `src/leadscore/fixtures.py`.** `synthetic_leads()` returns a frame with exactly the 37 columns the contract names, the documented conversion rate, and the defects the pipeline has code for — `Select` placeholders, missing numerics, near-constant flag columns and a deliberately leaky `Tags`. It raises if config gains a column the fixture does not have, so CI cannot drift into testing a relaxed contract. The row count deliberately differs from 9,240, so every fixture run trips the drift warning and can never be mistaken for the real upload. No number produced from it may be reported as a result.

**The smoke test is the one that earns its keep.** `tests/test_smoke.py` runs validate → split → cross-validate → track → report on 300 synthetic rows in about ten seconds, in a temporary directory. Phase 3 shipped two bugs — a package that was not importable and an MLflow store that refused writes — which `ruff` and 81 unit tests could not see, because both only exist when the chain actually runs. This test sees them. Run it with `make smoke`, and run `scripts/doctor.py` when it fails, to tell an environment fault from a code fault.

## Unit tests

### `test_config.py`
- documented defaults load when no env var is set
- an env var overrides its default, with the right type
- a bad value (negative seed, `test_size` of 2.0) fails at import, not at use
- the `shipping` feature list contains **none** of the banned leakage columns — the single most important assertion in the suite
- grade bands are ordered and cover 0–100 without a gap

### `test_schema.py`
Three corruptions, three distinct readable errors:
- a required column dropped
- `Converted` containing `2`
- `TotalVisits` containing a string

Plus: `"Select"` becomes null in every object column; a negative `TotalVisits` is rejected; the row-count/target-rate warning fires on a drifted frame.

### `test_features.py`
- a category value **never seen in training** transforms without raising, and lands in `Other`
- a null in every nullable column still produces a complete feature row
- the fitted transformer's feature names are stable across save → load
- `shipping` and `audit_with_leakage` both build, and the leakage set is strictly larger
- transforming the same frame twice gives identical output (no fitted state mutating on transform)

## API contract tests

- `/health` → 200 with a `model_version`
- `/model-info` → 200, and its `grade_bands` match the model card byte for byte
- `/score` valid → 200, response matches the schema, `score` ∈ 0–100, `grade` ∈ {A,B,C}, **exactly three reasons**
- `/score` negative `total_visits` → 422, with `field: "total_visits"`
- `/score` unknown extra field → 422 (not silently ignored)
- `/score` unknown category value → **200**, not an error
- `/score` missing a required field → 422
- `/score/batch` 1,001 leads → 413
- `/score/batch` one invalid lead among valid ones → 422, nothing scored, log unchanged
- `/score/batch` preserves input order
- `/feedback` unknown `prospect_id` → 404 and no row written
- `/feedback` twice for the same prediction → 409
- a scoring call writes exactly one prediction row per lead
- a failing log write still returns 200 (log failure is simulated)
- the response carries no stack trace on a forced internal error

## Model quality gate

Run as a test so it fails CI like anything else, in `test_model_quality.py`:

1. test **ROC-AUC must beat the logistic-regression baseline** — if the gradient-boosted model cannot beat a linear baseline, it has no reason to exist
2. test **Brier must not exceed `LEADSCORE_GATE_MAX_BRIER`** — a sharper ranking that lies about probabilities is a regression
3. **Capture@20% must beat 0.20** (the random floor) and must beat the one-rule baseline
4. the fitted model exposes every feature named in the card, and no banned column
5. a **deliberately crippled model** (labels shuffled) must be **rejected** — this tests the gate itself, which is otherwise never exercised

Floors are set after the first real run and recorded in config. The rule in `CLAUDE.md`: report the numbers, never raise the gate to make a model pass.

## Edge cases to cover explicitly

| Case | Expected |
| --- | --- |
| Lead with every optional field null | scores; reasons fall back to available features |
| `total_time_spent_on_website` = 0 | scores low, no error |
| Extreme value (999,999 seconds) | scores; no crash; flagged in the reliability check |
| All-`"Select"` categorical row | treated as all-missing, scores |
| Duplicate `prospect_id` in one batch | both scored, two log rows, same id — allowed, documented |
| CSV with columns in a different order | works (keyed by name, never by position) |
| CSV with extra unrelated columns | ignored with a notice, not an error |
| Empty CSV / header only | the empty state, not a traceback |
| Unicode in a category value | round-trips through transform, log and CSV download |
| Model file missing at startup | the app refuses to start |
| Model card missing but model present | 503 `model_unavailable`; no scoring with unknown grade bands |
| Disk full on log write | score still returned, `ERROR` logged |

## Reproducibility test

`test_two_runs_on_the_same_fixture_produce_identical_metrics` in `tests/test_smoke.py`: run
the whole selection stage twice with the same seed and assert every approach's `mean_auc` and
`std_auc` are **exactly** equal, plus an identical held-out index — otherwise the metrics would
be comparing two different test sets and agreeing by luck.

Equality is exact rather than rounded to six decimal places. Same computation, same bytes,
same seed: anything but an identical float is a bug, and rounding would hide its first
symptom.

The assertion is sensitive, which was checked rather than assumed: changing the seed from 42
to 7 moves three of the four approaches' `mean_auc` (the fourth is the random baseline, which
is 0.5 by construction).

**This layer was specified from 2026-11-13 and did not exist until 2026-12-14.** What existed
was `test_the_same_seed_reproduces_the_same_split`, which checks the split and says nothing
about the models fitted on it — an unseeded estimator or a dict-ordering dependency would pass
it and still make every published number unverifiable.

**And it is still a same-machine test, which CI proved on 2026-12-15.** Running twice on one
computer cannot catch a result that depends on the computer. The test-set fingerprint hashed
rows rendered by `to_csv`, whose line terminator follows `os.linesep`, so the identical 1,848
held-out rows hashed as `96bd2303a5905bf5` on Windows and `7300eedd45aa72f5` on a Linux runner
— and the `model` job reported a moved test set that had not moved (D-043). The rendering is
now pinned to LF and
`test_the_fingerprint_does_not_depend_on_the_platform_newline` compares against an explicitly
LF-rendered hash, so dropping the pin fails the suite on any platform. The general point is
worth keeping: a cross-platform claim needs a cross-platform run, and CI is the only place
this project has one.

## CI pipeline

On every push, in two parallel jobs:

**`check`** — the Python half:

1. checkout, set up Python 3.11, **check the lockfile is portable**, install from it
2. `scripts/doctor.py`, then `ruff check`
3. `pytest` (everything except the quality gate)
4. train a throwaway fixture model so the image has one
5. `docker build`, then: import every third-party package inside the image, run it and poll
   `/health`, **poll again with `PORT=8080` injected** (the Cloud Run contract), score a lead
   through it, and report the image size against the 1.5 GB target

**`web`** — the front end:

6. `npm ci` from `web/package-lock.json`, `npm run lint`, `npx tsc --noEmit`, `npm test`,
   `npm run build`. Added 2026-12-14; before that the front end was checked on the author's
   machine only, so a type error or a broken build could reach `main` unnoticed

On `main` only:

5. download the dataset with the Kaggle token from secrets
6. `make train`
7. the model quality gate
8. publish `model.joblib` + `model_card.json` as a build artifact

A red build blocks the merge. CI does not auto-deploy a model that failed the gate.

## Manual acceptance, before delivery

| # | Check | Pass condition |
| --- | --- | --- |
| 1 | Clean clone → README steps → `make train` | both artifacts written, no undocumented step |
| 2 | `docker compose up` | API on 8000, dashboard on 8501 |
| 3 | Rank 200 real leads in the dashboard | sorted table, grades, reasons, download works |
| 4 | Change one field in "Try one lead" | the score moves in the direction the reasons imply |
| 5 | Kill the API, use the dashboard | the service-down message, upload preserved |
| 6 | Read the model card as a sceptic | every number traceable to a run; limits present |
| 7 | **A friend runs it from the README with no help** (T-701) | they succeed; every stumble becomes a README fix |
| 8 | Secret and data sweep of git history (T-702) | zero findings |

## What is not tested, and why

No load testing (a demo on a free tier; the batch cap is the control), no browser automation of the front end (the charts' *data rules* are unit-tested in `web/components/CaptureChart.test.ts`, which is where the claims about honesty live; the DOM itself is not a contract worth testing at this scale, and the manual checks cover it), no fairness audit (stated as a limit on the model card rather than claimed), no security pen-test (no auth surface, no user data). Each of these is a deliberate omission, not an oversight — and each is written on the model card or in doc 09 where a reader would look for it.
