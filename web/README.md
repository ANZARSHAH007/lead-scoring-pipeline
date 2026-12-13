# `web/` — the browser front end (task T-606)

A Next.js client for the scoring API. **It is a client, not the product.** The pipeline in
`src/leadscore/` is the product and this app is one window onto its HTTP API, which is why a
change to the model needs no change here.

## Why this exists

Recorded as OQ-14 in `docs/13`, decided as D-038. A Streamlit dashboard filled this role
until 2026-11-27 and `dashboard/` was deleted with it; a Streamlit app looks like a Streamlit
app, and the owner wanted the production shape — a real front end against a real HTTP API,
with routes, a build step and a deployable artifact. Nothing in `src/` changed to make it
possible, because the API was already the boundary. Sentences in this file described
`dashboard/` in the present tense until 2026-12-09, nine days after it stopped existing.

## Running it

Two processes. The API must be up; this app holds no model and computes no score.

```powershell
# terminal 1 - the Python API
cd ..
.venv\Scripts\python -m uvicorn leadscore.api.main:app --port 8000

# terminal 2 - this app
npm run dev        # http://localhost:3000
```

`NEXT_PUBLIC_API_BASE_URL` points it elsewhere; it defaults to `http://localhost:8000`.

**CORS matters here and did not before.** Streamlit called the API from the server side,
where the same-origin policy does not apply. A browser does not, so the API allows named
origins via `LEADSCORE_CORS_ORIGINS` — never `*`, which cannot carry credentials and
announces the API as open to everything (docs/09).

## Layout

```
app/
  layout.tsx          the shell: self-hosted fonts, skip link, sidebar
  page.tsx            redirects to /rank, the default page
  globals.css         the design tokens - the only place colours and spacing are defined
  rank/page.tsx       Rank leads   - upload a CSV, get a call list
  try/page.tsx        Try one lead - one form, one score, three reasons
  model/page.tsx      Model card   - the numbers, the baselines, the limits
components/
  Nav.tsx             routes + live API status
  ui.tsx              grade chips, stat tiles, band headings, error states
  CaptureChart.tsx    the one figure: this model against its baselines
lib/
  api.ts              the typed client; every response shape mirrors schemas.py
  csv.ts              parsing and validation, kept out of the component so it is testable
```

## The rules this app is written to

They are not invented here. `design-system/lead-scoring-pipeline/MASTER.md` holds the tokens,
`docs/08` the colour and chart rules, and `design-system/.../pages/*.md` the per-page layout,
states and explicit "do not" lists. Three worth repeating because they are easy to break:

- **Nothing is recomputed.** Grades, metrics, cut-offs and the feature list all come from
  `/model-info`. A constant typed into this app would be a second source of truth and the
  first one to go stale.
- **Colour is never the only encoding.** Every grade chip carries its letter; every reason
  carries an arrow and a screen-reader phrase; every bar in the chart is directly labelled.
- **A missing number is not a zero.** A baseline without the headline metric is left out of
  the chart rather than plotted at the origin, which would invent a comparison.

## Checks

```powershell
npx tsc --noEmit    # types
npx eslint .        # lint
npm run test        # 58 tests: the charts' and the CSV parser's data rules
npm run build       # the real check: a production build of all four routes
```
