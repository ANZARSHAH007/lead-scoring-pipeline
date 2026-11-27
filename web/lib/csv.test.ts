/**
 * The CSV rules (task T-606).
 *
 * These exist because `lib/csv.ts` is where the front end makes decisions a user cannot see:
 * what counts as missing, which columns are ignored, what happens past the batch cap. A
 * component test would not reach them, and the Python side has 311 tests — a front end with
 * none would be the weak half of the same product.
 */

import { describe, expect, it } from "vitest";

import { readCsv, REQUIRED_COLUMNS, sampleCsv } from "./csv";

const MAX = 1000;
const HEADER = "prospect_id,lead_origin,total_time_spent_on_website";

describe("required columns", () => {
  it("names every missing required column rather than failing vaguely", () => {
    const result = readCsv("prospect_id\nabc\n", MAX);
    expect(result.ok).toBe(false);
    expect(result.missing).toEqual(["lead_origin", "total_time_spent_on_website"]);
    expect(result.message).toContain("lead_origin");
    expect(result.leads).toHaveLength(0);
  });

  it("sends nothing when the file is rejected", () => {
    // The page promises "Nothing was sent." That promise is kept here, not in the component.
    expect(readCsv("nonsense\n1\n", MAX).leads).toHaveLength(0);
  });

  it("accepts a file carrying only the required columns", () => {
    const result = readCsv(`${HEADER}\nlead-1,API,900\n`, MAX);
    expect(result.ok).toBe(true);
    expect(result.leads).toEqual([
      { prospect_id: "lead-1", lead_origin: "API", total_time_spent_on_website: 900 },
    ]);
  });
});

describe("what counts as missing", () => {
  it.each(["", "Select", "select", "NA", "n/a", "null", "none", "NaN"])(
    "omits %o rather than sending it as a category",
    (blank) => {
      const result = readCsv(
        `${HEADER},lead_source\nlead-1,API,900,${blank}\n`,
        MAX,
      );
      // Omitted, not sent as the empty string: the pipeline treats these as missing in
      // training, and scoring a lead against a category the model never saw is a silent bug.
      expect(result.leads[0]).not.toHaveProperty("lead_source");
    },
  );

  it("keeps a real category", () => {
    const result = readCsv(`${HEADER},lead_source\nlead-1,API,900,Google\n`, MAX);
    expect(result.leads[0].lead_source).toBe("Google");
  });
});

describe("types", () => {
  it("reads numbers as numbers and drops unparsable ones", () => {
    const result = readCsv(
      `${HEADER},total_visits,page_views_per_visit\nlead-1,API,900,7,2.5\nlead-2,API,900,oops,1\n`,
      MAX,
    );
    expect(result.leads[0].total_visits).toBe(7);
    expect(result.leads[0].page_views_per_visit).toBe(2.5);
    expect(result.leads[1]).not.toHaveProperty("total_visits");
  });

  it.each([
    ["true", true],
    ["TRUE", true],
    ["yes", true],
    ["1", true],
    ["false", false],
    ["no", false],
    ["0", false],
  ])("reads %o as the boolean %o", (raw, expected) => {
    const result = readCsv(`${HEADER},do_not_email\nlead-1,API,900,${raw}\n`, MAX);
    expect(result.leads[0].do_not_email).toBe(expected);
  });

  it("omits a boolean it cannot read rather than guessing false", () => {
    const result = readCsv(`${HEADER},do_not_email\nlead-1,API,900,maybe\n`, MAX);
    expect(result.leads[0]).not.toHaveProperty("do_not_email");
  });
});

describe("columns the model does not use", () => {
  it("ignores them instead of refusing the file", () => {
    // Real exports carry extra columns, several of them the banned leakage ones. Refusing
    // such a file would make the product unusable on the data it exists for.
    const result = readCsv(`${HEADER},Tags,Lead Quality\nlead-1,API,900,hot,High\n`, MAX);
    expect(result.ok).toBe(true);
    expect(result.ignored).toEqual(["Tags", "Lead Quality"]);
    expect(result.leads[0]).not.toHaveProperty("Tags");
  });
});

describe("edge cases that are states, not errors", () => {
  it("treats a header-only file as empty, not broken", () => {
    const result = readCsv(`${HEADER}\n`, MAX);
    expect(result.ok).toBe(true);
    expect(result.rows).toBe(0);
    expect(result.leads).toHaveLength(0);
  });

  it("caps at the batch limit and says so in plain words", () => {
    const rows = Array.from({ length: 5 }, (_, i) => `lead-${i},API,900`).join("\n");
    const result = readCsv(`${HEADER}\n${rows}\n`, 3);
    expect(result.truncated).toBe(3);
    expect(result.leads).toHaveLength(3);
    expect(result.rows).toBe(5);
    expect(result.message).toContain("first 3");
  });

  it("gives a row without an id one, so a lead is never silently dropped", () => {
    const result = readCsv(`${HEADER}\n,API,900\n`, MAX);
    expect(result.leads[0].prospect_id).toBe("row-1");
  });

  it("tolerates whitespace around headers", () => {
    const result = readCsv(
      " prospect_id , lead_origin , total_time_spent_on_website \nlead-1,API,900\n",
      MAX,
    );
    expect(result.ok).toBe(true);
    expect(result.missing).toEqual([]);
  });
});

describe("the sample file", () => {
  it("is accepted by the very parser the upload path uses", () => {
    // A sample the app offers and then rejects would be the worst possible first impression.
    const result = readCsv(sampleCsv(), MAX);
    expect(result.ok).toBe(true);
    expect(result.leads).toHaveLength(25);
    expect(result.ignored).toEqual([]);
    for (const column of REQUIRED_COLUMNS) {
      expect(sampleCsv()).toContain(column);
    }
  });

  it("carries the shapes the pipeline handles, not a clean fiction", () => {
    const result = readCsv(sampleCsv(), MAX);
    // At least one lead is missing at least one optional field - blanks and `Select` are
    // what real exports look like, and the sample should prove the app survives them.
    expect(
      result.leads.some((lead) => Object.keys(lead).length < 14),
    ).toBe(true);
  });
});
