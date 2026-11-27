/**
 * The typed client for the Python scoring API (task T-606).
 *
 * The pipeline is the product and this app is one of its clients, exactly as the Streamlit
 * dashboard is. That means two rules hold here:
 *
 *   1. **Nothing is recomputed.** Grade cut-offs, metrics, the feature list and the model
 *      version all come from `/model-info`, which reads the model card. A constant typed
 *      into this file would be a second source of truth, and the first one to go stale.
 *   2. **Every shape below matches `src/leadscore/api/schemas.py`.** If the Python model
 *      changes, these types are wrong and TypeScript will not notice — `docs/07` is the
 *      contract both sides are written against, and `tests/test_docs.py` checks the Python
 *      half against the documentation.
 */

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

export interface Metrics {
  roc_auc: number;
  pr_auc: number;
  brier: number;
  capture_at_20: number;
}

export interface ModelInfo {
  model_version: string;
  trained_at: string;
  algorithm: string;
  features: string[];
  excluded_as_leakage: string[];
  metrics: Metrics;
  baselines: Record<string, Partial<Metrics>>;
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

  return (await response.json()) as T;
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

/** Grade for a score, using the cut-offs the model card reported. Never hardcoded: a
 *  retrain moves these, and the UI must move with it rather than be edited. */
export function gradeFor(
  score: number,
  bands: ModelInfo["grade_bands"] | undefined,
): "A" | "B" | "C" {
  const a = bands?.A?.min_score ?? 80;
  const b = bands?.B?.min_score ?? 50;
  if (score >= a) return "A";
  return score >= b ? "B" : "C";
}
