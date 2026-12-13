/**
 * The typed client for the Python scoring API (task T-606).
 *
 * The pipeline is the product and this app is one of its clients. That means two rules
 * hold here:
 *
 *   1. **Nothing is recomputed.** Grade cut-offs, metrics, the feature list and the model
 *      version all come from `/model-info`, which reads the model card. A constant typed
 *      into this file would be a second source of truth, and the first one to go stale.
 *   2. **Every shape below matches `src/leadscore/api/schemas.py`.** If the Python model
 *      changes, these types are wrong and TypeScript will not notice — `docs/07` is the
 *      contract both sides are written against, and `tests/test_docs.py` checks the Python
 *      half against the documentation.
 */

/** A request that has not answered by now is treated as unreachable rather than pending. */
export const REQUEST_TIMEOUT_MS = 30_000;

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:8000";

/** The 13 admissible fields plus the caller's own id. No field here is one the sales team
 *  fills in after contacting a lead — the form is itself a statement of the leakage rule. */
export interface Lead {
  prospect_id: string;
  lead_origin?: string | null;
  lead_source?: string | null;
  do_not_email?: boolean | null;
  do_not_call?: boolean | null;
  total_visits?: number | null;
  total_time_spent_on_website?: number | null;
  page_views_per_visit?: number | null;
  specialization?: string | null;
  current_occupation?: string | null;
  what_matters_most?: string | null;
  city?: string | null;
  country?: string | null;
  how_did_you_hear?: string | null;
}

export interface Reason {
  feature: string;
  direction: "up" | "down";
  text: string;
}

export interface ScoreResult {
  prospect_id: string;
  score: number;
  probability: number;
  grade: "A" | "B" | "C";
  reasons: Reason[];
  model_version: string;
}

export interface BatchResponse {
  results: ScoreResult[];
  count: number;
  model_version: string;
  request_id: string;
}

export interface Health {
  status: string;
  model_version: string;
  model_loaded: boolean;
  uptime_seconds: number;
}

/**
 * **Every metric is nullable, and that is the whole point.** The API sends `null` for a
 * metric the model card does not carry, never `0.0` - before D-039 it zero-filled, which
 * made every `typeof value === "number"` check in this app unreachable and turned an
 * unmeasured metric into a published `0.000`. Optional **and** nullable, so that
 * `typeof value === "number"` is the one correct guard for both an absent key and an
 * explicit null: the type is what stops the fabricated zero coming back.
 */
export interface Metrics {
  roc_auc?: number | null;
  pr_auc?: number | null;
  brier?: number | null;
  capture_at_20?: number | null;
}

/** The card's own plain-English summary, written by the training run. Rendering this rather
 *  than composing a sentence here is what keeps the claim attributable to a logged run. */
export interface Headline {
  metric: string;
  value: number;
  says: string;
}

/** One decile of the cumulative gain curve. `cumulative_capture` at decile 2 is the
 *  headline Capture@20% by construction. */
export interface GainPoint {
  decile: number;
  leads: number;
  conversions: number;
  conversion_rate: number;
  lift: number;
  cumulative_capture: number;
}

/**
 * One bin of the reliability curve: what the model promised against what happened.
 *
 * `mean_predicted` and `observed_rate` are `null` for a bin no lead landed in. They are not
 * zero: a bin with no leads has no observed rate, and plotting one as 0 would draw a model
 * that promised something and delivered nothing.
 */
export interface ReliabilityPoint {
  bin_low: number;
  bin_high: number;
  leads: number;
  mean_predicted?: number | null;
  observed_rate?: number | null;
}

/** One bar of the score histogram, split by what actually happened to those leads. */
export interface ScoreBand {
  score_low: number;
  score_high: number;
  converted: number;
  lost: number;
  /** This band's share of all the leads that converted, 0-1. */
  converted_share: number;
  /** This band's share of all the leads that did not, 0-1. */
  lost_share: number;
}

/** One source column's share of the model's total attribution. */
export interface ImportantColumn {
  column: string;
  /** The business label, sent by the API so no client has to own a mapping. */
  label: string;
  mean_abs_shap: number;
  share: number;
  rank: number;
}

/**
 * Global importance, with how it was produced attached to it.
 *
 * `method` travels with the numbers on purpose: "feature importance" names at least four
 * different quantities, and a bar chart that does not say which one it is showing is not
 * evidence of anything. The chart renders the string rather than asserting a method here.
 */
export interface FeatureImportance {
  method: string;
  fitted_on: string;
  columns: ImportantColumn[];
}

export interface ModelInfo {
  model_version: string;
  trained_at: string;
  algorithm: string;
  /** The calibration method actually applied. "none" is the measured outcome here (D-020). */
  calibration: string;
  headline: Headline | null;
  features: string[];
  excluded_as_leakage: string[];
  metrics: Metrics;
  /** Every measured approach except the shipped model, including `lightgbm_leakage` - which
   *  the model card page must show, labelled, because it is the comparison the project
   *  exists to make. */
  baselines: Record<string, Metrics>;
  gain_curve: GainPoint[];
  /** The card's reliability table: ten bins of promised percentage against observed rate.
   *  Empty for a card written before D-039 added it, so every consumer must tolerate []. */
  reliability: ReliabilityPoint[];
  /** The score histogram split by outcome, as the training run measured it on the test set. */
  score_distribution: ScoreBand[];
  /** Mean absolute SHAP per source column. `null` when the card carries no importance block. */
  feature_importance: FeatureImportance | null;
  grade_bands: Record<"A" | "B" | "C", { min_score: number }>;
  limits: string[];
}

/** The API is unreachable, as distinct from the API saying no. The two need different
 *  screens: one is "start the server", the other is "your input was rejected". */
export class ApiUnreachable extends Error {
  constructor(public readonly url: string, cause?: unknown) {
    super(`Could not reach the scoring service at ${url}`);
    this.name = "ApiUnreachable";
    this.cause = cause;
  }
}

/** The API answered with an error. `detail` is the message it chose; we never invent one. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: string,
    public readonly field?: string,
  ) {
    super(detail);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
      // Without this a hung service leaves the caller's loading state true forever: the
      // skeleton pulses, nothing arrives, and there is no message and no way out.
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    // A network-level failure: the server is down, the port is wrong, or CORS refused the
    // request before any response existed. None of those are the user's fault.
    throw new ApiUnreachable(url, cause);
  }

  if (!response.ok) {
    // The API returns one error shape on purpose (docs/07): {detail, code, field}. Read it
    // rather than guessing from the status code.
    let detail = `${response.status} ${response.statusText}`;
    let field: string | undefined;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") detail = body.detail;
      if (typeof body?.field === "string") field = body.field;
    } catch {
      /* a non-JSON error body; the status line is all we have */
    }
    throw new ApiError(response.status, detail, field);
  }

  try {
    return (await response.json()) as T;
  } catch (cause) {
    // A 200 whose body is not JSON - a proxy or tunnel serving HTML, typically. Without
    // this the raw SyntaxError reaches the screen.
    throw new ApiUnreachable(url, cause);
  }
}

export const api = {
  health: () => request<Health>("/health"),
  modelInfo: () => request<ModelInfo>("/model-info"),
  score: (lead: Lead) =>
    request<ScoreResult>("/score", { method: "POST", body: JSON.stringify(lead) }),
  scoreBatch: (leads: Lead[]) =>
    request<BatchResponse>("/score/batch", {
      method: "POST",
      body: JSON.stringify({ leads }),
    }),
};

/* `gradeFor()` used to live here with `?? 80` / `?? 50` fallbacks. It was exported, imported
   nowhere, and wrong: the real cut-offs are 76 and 26. A grade always arrives with the score
   from `/score`, so nothing needs to derive one - D-039 deleted it rather than fix it. */
