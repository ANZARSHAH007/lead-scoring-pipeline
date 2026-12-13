# 07 — API Documentation

FastAPI, JSON over HTTP, no authentication in P1 (see doc 09). Interactive docs at `/docs` are part of the demo, so schemas and examples are written to be read by a human.

Base URL, local: `http://localhost:8000`

All payload values below are **shapes, not results** — real values come from the dataset.

**Built 2026-11-19 (T-502 to T-506).** Two things changed from this document's first draft, both recorded in docs/14:

- `last_activity` is **gone from the request**. The activity columns were excluded as leakage (D-016), so the model cannot use it; accepting the field would tell a caller it matters (D-025). Sending it now returns `422`.
- `how_did_you_hear` was **added**: it is one of the 13 admissible columns and the first draft omitted it.

The request body therefore carries exactly the 13 source columns the shipping model was fitted on, and `tests/test_api.py` asserts that correspondence rather than trusting it.

## Conventions

- Field names are `snake_case`, lower-cased versions of the CSV columns.
- Every response that involves a model carries `model_version`.
- Times are ISO 8601 with a `Z` suffix (UTC).
- Errors are JSON with a stable shape; never an HTML traceback.
- A request body is validated by Pydantic before any model code runs.

## Endpoints

| Method | Path | Purpose | Auth |
| --- | --- | --- | --- |
| GET | `/health` | liveness + which model is loaded | none |
| GET | `/model-info` | version, training date, metrics, features, grade bands | none |
| POST | `/score` | score one lead | none |
| POST | `/score/batch` | score up to 1,000 leads | none |
| POST | `/feedback` | report the real outcome for a scored lead | none in P1 |

---

### GET `/health`

Cheap, no model inference. Used by Docker, CI smoke tests and the host's health check.

```json
{
  "status": "ok",
  "model_version": "20261118-6ae06cc8",
  "model_loaded": true,
  "uptime_seconds": 4213
}
```

`/health` answers `200` whenever the process is up. It does **not** return `503`: the app refuses to start at all if `models/model.joblib` is missing — a service that cannot score is better down than serving a fake score — so "up but modelless" is a state the lifespan hook makes unreachable. The handler keeps one last-resort branch for it (`status: "degraded"`, `model_loaded: false`, still `200`), marked `pragma: no cover` because nothing can reach it. This paragraph described a `503` that no code path returns until 2026-12-09.

---

### GET `/model-info`

Everything the app's model card page needs, read from `model_card.json`. Nothing is recomputed per request.

```json
{
  "model_version": "20261209-6ae06cc8",
  "trained_at": "2026-12-09T12:42:36+00:00",
  "algorithm": "LightGBM, Optuna-tuned",
  "calibration": "none",
  "headline": {"metric": "capture_at_20", "value": 0.441, "says": "calling the top 20% of scored leads reaches 44.1% of all conversions"},
  "features": ["total_visits", "total_time_spent_on_website", "..."],
  "excluded_as_leakage": ["Tags", "Lead Quality", "Asymmetrique Activity Index", "..."],
  "metrics": {"roc_auc": 0.864536, "pr_auc": 0.805037, "brier": 0.141977, "capture_at_20": 0.441011},
  "baselines": {"one_rule": {"roc_auc": 0.645973, "pr_auc": 0.569334, "brier": 0.240976, "capture_at_20": 0.352528}, "...": {}},
  "gain_curve": [{"decile": 1, "leads": 185, "conversions": 173, "conversion_rate": 0.9351, "lift": 2.427, "cumulative_capture": 0.243}, "..."],
  "reliability": [{"bin_low": 0.0, "bin_high": 0.1, "leads": 498, "mean_predicted": 0.058125, "observed_rate": 0.066265}, "..."],
  "score_distribution": [{"score_low": 0, "score_high": 5, "converted": 7, "lost": 117, "converted_share": 0.009831, "lost_share": 0.102993}, "..."],
  "feature_importance": {
    "method": "mean absolute SHAP value per source column, as a share of the total",
    "fitted_on": "training rows",
    "columns": [{"column": "Total Time Spent on Website", "label": "Time on website", "mean_abs_shap": 0.918971, "share": 0.290307, "rank": 1}, "..."]
  },
  "grade_bands": {"A": {"min_score": 76}, "B": {"min_score": 26}, "C": {"min_score": 0}},
  "limits": ["Scores one public dataset of 9,240 leads...", "..."]
}
```

Every value above is read from `models/model_card.json`; the `"..."` strings mark where a real array continues. Three things in that body are contracts rather than conveniences:

- **Every metric is `float | None`.** A metric the card does not carry is sent as `null`, never as `0.0`. A zero-filled metric is a fabricated measurement, and until D-039 this endpoint sent one.
- **`calibration` is the measured outcome, not an aspiration.** It reads `"none"` because three calibrators were fitted out-of-fold during training and none improved on the raw model's Brier (D-020). `reliability` is the evidence for that decision: ten bins of promised percentage against observed rate, so a client can draw the curve rather than take the claim. `mean_predicted` and `observed_rate` are `null` for an empty bin, because `NaN` is not valid JSON.
- **`feature_importance.method` travels with the numbers.** "Feature importance" names at least four different quantities; a client that renders the bars without the method is showing a chart that is not evidence of anything. These are mean absolute SHAP values per *source* column, grouped up from the one-hot columns, with the absolute value taken before grouping — signed values cancel across leads and would rank a column that pushes half the leads up and half down as unimportant.

`label` on an importance column is attached by the API from its own mapping, not stored in the card: the card keeps the raw column name, and no client has to own a dictionary of business labels. The grade bands are the cut-offs that training run produced — the API never hardcodes them and never defaults them (D-039), which is what lets a retrain move them without a code change.

`gain_curve`, `reliability`, `score_distribution` and `feature_importance` are all `[]` or `null` for a card written before the run that added them, so a client must tolerate an absent section rather than assume one.

---

### POST `/score`

Scores one lead using only fields known at arrival.

**Request**

```json
{
  "prospect_id": "7927b2df-8bba-4d29-b9a2-b6e0beafe620",
  "lead_origin": "Landing Page Submission",
  "lead_source": "Google",
  "do_not_email": false,
  "do_not_call": false,
  "total_visits": 5,
  "total_time_spent_on_website": 1532,
  "page_views_per_visit": 2.5,
  "specialization": "Finance Management",
  "current_occupation": "Working Professional",
  "what_matters_most": "Better Career Prospects",
  "city": "Mumbai",
  "country": "India",
  "how_did_you_hear": "Online Search"
}
```

| Field | Type | Required | Rules |
| --- | --- | --- | --- |
| `prospect_id` | string | yes | 1–64 chars; echoed back and written to the log |
| `lead_origin` | string | yes | unknown value → `Other`, no error |
| `lead_source` | string | no | null allowed |
| `do_not_email`, `do_not_call` | bool | no | default `false` |
| `total_visits` | int | no | **≥ 0**; negative → 422 |
| `total_time_spent_on_website` | int | yes | **≥ 0**, seconds |
| `page_views_per_visit` | float | no | **≥ 0** |
| `specialization`, `current_occupation`, `what_matters_most`, `city`, `country`, `how_did_you_hear` | string | no | `"Select"` is accepted and treated as missing, as are blanks |

Unknown extra fields are rejected (`extra="forbid"`), so a typo'd field name fails loudly instead of being silently dropped and scored wrong.

**Response `200`**

```json
{
  "prospect_id": "7927b2df-8bba-4d29-b9a2-b6e0beafe620",
  "score": 82,
  "probability": 0.82,
  "grade": "A",
  "reasons": [
    {"feature": "total_time_spent_on_website", "direction": "up",   "text": "Spent a long time on the website"},
    {"feature": "current_occupation",          "direction": "up",   "text": "Working professional"},
    {"feature": "lead_source",                 "direction": "down", "text": "Came from a Google search"}
  ],
  "model_version": "lgbm-2026-11-26",
  "scored_at": "2026-11-27T09:14:02Z"
}
```

Always exactly three reasons, ordered by absolute contribution. `direction` is `up` if the feature raised the score.

---

### POST `/score/batch`

```json
{ "leads": [ { "prospect_id": "...", "lead_origin": "Landing Page Submission", "total_time_spent_on_website": 1532 } ] }
```

- `leads`: 1–1,000 items, each identical to the `/score` body — `lead_origin` and `total_time_spent_on_website` included, since both are required. This example omitted `lead_origin` until 2026-12-09 and would have been rejected with `422` and `field: "leads.0.lead_origin"`. Over the cap → `413`.
- Response: `{"results": [...], "count": 2, "model_version": "...", "request_id": "..."}`, same order as the request, one object per lead.
- `request_id` groups the batch in the prediction log.
- **Partial failure:** the whole batch is validated first. If any lead is invalid the call returns `422` listing the failing indexes and nothing is scored — a half-scored batch would be worse than none.

---

### POST `/feedback`

```json
{
  "prospect_id": "7927b2df-8bba-4d29-b9a2-b6e0beafe620",
  "converted": true,
  "note": "signed up after the second call"
}
```

`200` → `{"recorded": true, "prediction_id": 4821}`. `404` if that `prospect_id` was never scored — nothing is written. `409` if the same outcome was already reported for that prediction.

This endpoint is **P2** on the cut list: it is the first thing dropped if the 2026-11-29 date is at risk.

## Errors

```json
{
  "detail": "total_visits must be greater than or equal to 0",
  "code": "validation_error",
  "field": "total_visits"
}
```

| Status | `code` | When |
| --- | --- | --- |
| 404 | `prospect_not_found` | feedback for an unscored lead |
| 409 | `already_reported` | duplicate feedback |
| 413 | `batch_too_large` | more than `LEADSCORE_MAX_BATCH` leads |
| 422 | `validation_error` | a field failed its rule; `field` names it. **Also malformed JSON** — FastAPI raises the same `RequestValidationError` for a body it cannot parse, and one handler answers both |
| 500 | `internal_error` | unexpected; the stack trace stays server-side |

Two rows were removed from this table on 2026-12-09 because no code path produced them: `400 bad_request` (malformed JSON is a `422`, verified against the running service) and `503 model_unavailable` (the app refuses to start without a model, so there is no running service without one).

## Behaviour guarantees

- The model and the SHAP explainer load **once**, in the FastAPI lifespan hook. No per-request loading.
- An unseen category value never errors — it maps to `Other` inside the fitted transformer.
- A failed prediction-log write never fails the response.
- No endpoint mutates the model. Retraining happens offline, out of band.
- Latency targets: p95 < 300 ms for `/score`, 1,000 leads in < 10 s for `/score/batch` (NFR-1, NFR-2), measured from the log's `latency_ms`. `test_api.py` reads the p95 back out of the prediction log and fails if it exceeds the target, so the number is measured rather than asserted.

## What the API deliberately does not do

No pagination (no list endpoint), no deletes, no partial updates, no CRM write-back, no auth/accounts, no CORS wildcard in production, no model management over HTTP. Each of those belongs to a later project; adding them here would be scope nobody asked for.
