/**
 * Turning an uploaded CSV into API payloads (task T-606).
 *
 * Deliberately separate from the component that renders the page, for the same reason
 * `dashboard/client.py` is separate from `dashboard/app.py`: this is the part with rules in
 * it, and rules should be testable without rendering anything.
 *
 * The accepted shape is **the same one the API's batch endpoint accepts**, so a file works in
 * either front end. That is a property worth keeping: two clients of one API that disagree
 * about its input are two bugs waiting to happen.
 */

import Papa from "papaparse";

import type { Lead } from "./api";

/** Matches `dashboard/client.REQUIRED_COLUMNS`. Everything else is optional. */
export const REQUIRED_COLUMNS = [
  "prospect_id",
  "lead_origin",
  "total_time_spent_on_website",
] as const;

/** Matches `leadscore.api.schemas.Lead`. A column outside this list is ignored, not an
 *  error: real exports carry extra columns, several of them deliberately banned ones. */
export const KNOWN_COLUMNS = [
  "prospect_id",
  "lead_origin",
  "lead_source",
  "do_not_email",
  "do_not_call",
  "total_visits",
  "total_time_spent_on_website",
  "page_views_per_visit",
  "specialization",
  "current_occupation",
  "what_matters_most",
  "city",
  "country",
  "how_did_you_hear",
] as const;

const NUMERIC = new Set([
  "total_visits",
  "total_time_spent_on_website",
  "page_views_per_visit",
]);
const BOOLEAN = new Set(["do_not_email", "do_not_call"]);

/** `Select` is this dataset's "no answer". The pipeline treats it as missing in training,
 *  so the front end must treat it as missing too — anything else scores a lead against a
 *  category the model never saw. */
const MISSING = new Set(["", "select", "na", "n/a", "null", "none", "nan"]);

function parseBoolean(raw: string): boolean | null {
  const value = raw.trim().toLowerCase();
  if (["true", "yes", "y", "1"].includes(value)) return true;
  if (["false", "no", "n", "0"].includes(value)) return false;
  return null;
}

export interface CsvCheck {
  ok: boolean;
  leads: Lead[];
  rows: number;
  missing: string[];
  ignored: string[];
  truncated: number | null;
  message?: string;
}

/**
 * Parse and check a CSV, returning payloads plus everything the page needs to explain
 * itself. Never throws for a bad file: a parse failure is a screen, not an exception.
 */
export function readCsv(text: string, maxBatch: number): CsvCheck {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
  });

  const headers = (parsed.meta.fields ?? []).map((field) => field.trim());
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) {
    return {
      ok: false,
      leads: [],
      rows: 0,
      missing,
      ignored: [],
      truncated: null,
      message: `This file is missing ${missing.length === 1 ? "a required column" : "required columns"}: ${missing.join(", ")}. Nothing was sent.`,
    };
  }

  const ignored = headers.filter(
    (header) => !(KNOWN_COLUMNS as readonly string[]).includes(header),
  );

  // An empty or header-only file is the empty state, not an error — the page spec says so.
  const dataRows = parsed.data.filter((row) =>
    Object.values(row).some((value) => (value ?? "").trim() !== ""),
  );
  if (!dataRows.length) {
    return { ok: true, leads: [], rows: 0, missing: [], ignored, truncated: null };
  }

  const truncated = dataRows.length > maxBatch ? maxBatch : null;
  const used = truncated ? dataRows.slice(0, truncated) : dataRows;

  const leads: Lead[] = used.map((row, index) => {
    const lead: Record<string, unknown> = {
      prospect_id: (row.prospect_id ?? "").trim() || `row-${index + 1}`,
    };
    for (const column of KNOWN_COLUMNS) {
      if (column === "prospect_id") continue;
      const raw = (row[column] ?? "").trim();
      if (MISSING.has(raw.toLowerCase())) continue; // omit, so the API sees it as missing
      if (NUMERIC.has(column)) {
        const value = Number(raw);
        if (Number.isFinite(value)) lead[column] = value;
      } else if (BOOLEAN.has(column)) {
        const value = parseBoolean(raw);
        if (value !== null) lead[column] = value;
      } else {
        lead[column] = raw;
      }
    }
    return lead as unknown as Lead;
  });

  return {
    ok: true,
    leads,
    rows: dataRows.length,
    missing: [],
    ignored,
    truncated,
    message: truncated
      ? `That file has ${dataRows.length.toLocaleString()} rows. Scoring the first ${truncated.toLocaleString()}, which is this service's per-request limit.`
      : undefined,
  };
}

/** The sample file the empty state offers. Synthetic, and carrying the shapes the pipeline
 *  actually handles: blanks, `Select`, and a missing number. */
export function sampleCsv(): string {
  const header = KNOWN_COLUMNS.join(",");
  const origins = ["API", "Landing Page Submission", "Lead Add Form", "Lead Import"];
  const sources = ["Google", "Direct Traffic", "Olark Chat", "Organic Search", "Reference"];
  const occupations = ["Unemployed", "Working Professional", "Student", "Select"];
  const rows = Array.from({ length: 25 }, (_, index) => {
    const n = index + 1;
    return [
      `sample-${String(n).padStart(3, "0")}`,
      origins[n % origins.length],
      n % 7 === 0 ? "Select" : sources[n % sources.length],
      n % 5 === 0 ? "true" : "false",
      "false",
      n % 11 === 0 ? "" : String((n * 3) % 17),
      String(120 * n + (n % 5) * 37),
      n % 9 === 0 ? "" : ((n % 6) + 1.5).toFixed(1),
      n % 4 === 0 ? "Select" : "Finance Management",
      occupations[n % occupations.length],
      "Better Career Prospects",
      n % 3 === 0 ? "Mumbai" : "Thane & Outskirts",
      "India",
      n % 8 === 0 ? "Select" : "Online Search",
    ].join(",");
  });
  return [header, ...rows].join("\n") + "\n";
}
