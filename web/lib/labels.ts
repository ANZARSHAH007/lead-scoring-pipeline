/**
 * Business language for everything the UI shows a number or an identifier for (D-039).
 *
 * The audit that produced this file found sixteen terms on screen that a salesperson or a
 * hiring manager could not read, and a `snake_case` column list on the page that asks a
 * non-technical user to prepare a file. The identifiers are real - the CSV genuinely needs
 * those column names - so nothing here hides them. They stop being the *first* thing read.
 *
 * One rule: **a gloss explains, it never asserts a number.** Every figure on screen still
 * comes from `/model-info`; the strings below say what a figure means, not what it is.
 */

/** API field name -> the words a rep would use. Keys match `Lead` in `lib/api.ts`. */
export const FIELD_LABEL: Record<string, string> = {
  prospect_id: "Lead id",
  lead_origin: "How the lead arrived",
  lead_source: "Source",
  total_time_spent_on_website: "Time on website (seconds)",
  total_visits: "Visits",
  page_views_per_visit: "Page views per visit",
  specialization: "Specialisation",
  current_occupation: "Current occupation",
  what_matters_most: "What matters most to them",
  city: "City",
  country: "Country",
  how_did_you_hear: "How they heard about it",
  do_not_email: "Do not email",
  do_not_call: "Do not call",
};

/** The words for a field, falling back to the identifier so a new column is never blank. */
export function labelFor(field: string): string {
  return FIELD_LABEL[field] ?? field;
}

/**
 * What each metric means, in one line, in the reader's vocabulary.
 *
 * These sit next to the number rather than in a tooltip: a tooltip does not exist on a
 * touch screen, and the explanation is the part a first-time reader needs most.
 */
export const METRIC_GLOSS: Record<string, string> = {
  capture_at_20:
    "of all the deals, the share you reach by calling only the best-scored fifth",
  roc_auc: "how often it puts a buyer above a non-buyer; 0.5 is a coin toss, 1.0 is perfect",
  pr_auc: "the same idea, judged only on how well it finds the buyers",
  brier: "how close the percentages are to reality; 0 is perfect",
};

/** Short headings for the same metrics, for a table where a sentence will not fit. */
export const METRIC_LABEL: Record<string, string> = {
  capture_at_20: "deals reached from the top 20%",
  roc_auc: "ranking quality",
  pr_auc: "finding the buyers",
  brier: "percentage accuracy",
};

/**
 * How each measured approach is named on screen, and whether it is the honest comparison.
 *
 * `leakage: true` marks the row that uses columns the sales team fills in *after* contacting
 * a lead. It is kept and labelled, never hidden: showing how much accuracy those columns
 * fake is the point of the project. The caption is why a reader must not quote it.
 */
export interface Approach {
  label: string;
  note?: string;
  leakage?: boolean;
}

export const APPROACH: Record<string, Approach> = {
  random: {
    label: "Calling in random order",
    note: "no model at all - the floor any ranking has to beat",
  },
  one_rule: {
    label: "A spreadsheet sorted by time on site",
    note: "the bar that matters, because it is what the alternative actually is",
  },
  logistic_regression: {
    label: "A simple linear model",
    note: "the standard first attempt; the shipped model has to beat it to exist",
  },
  lightgbm_shipped: { label: "This model" },
  lightgbm_leakage: {
    label: "The same model, allowed to cheat",
    note: "uses columns a rep fills in after contacting the lead, so it cannot be shipped - it is here to show how much accuracy those columns fake",
    leakage: true,
  },
};

export function approachFor(name: string): Approach {
  return APPROACH[name] ?? { label: name.replace(/_/g, " ") };
}

/** A percentage from a 0-1 fraction, or null when the metric was never measured. */
export function asPercent(value: number | null | undefined, places = 1): string | null {
  return typeof value === "number" ? `${(value * 100).toFixed(places)}%` : null;
}

/** Brier and the AUCs read as three decimals; capture reads as a percentage. */
export function formatMetric(key: string, value: number | null | undefined): string {
  if (typeof value !== "number") return "not measured";
  return key === "capture_at_20" ? `${(value * 100).toFixed(1)}%` : value.toFixed(3);
}
