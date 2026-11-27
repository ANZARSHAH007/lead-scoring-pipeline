/**
 * The chart's data rule (task T-606).
 *
 * `captureRows` is separated from the component for one reason: the rule about a missing
 * baseline is a claim about honesty, and a claim about honesty should be checked.
 */

import { describe, expect, it } from "vitest";

import { captureRows } from "./CaptureChart";
import type { ModelInfo } from "@/lib/api";

function info(overrides: Partial<ModelInfo> = {}): ModelInfo {
  return {
    model_version: "test-1",
    trained_at: "2026-11-21T00:00:00+00:00",
    algorithm: "LightGBM",
    features: [],
    excluded_as_leakage: [],
    metrics: { roc_auc: 0.865, pr_auc: 0.805, brier: 0.142, capture_at_20: 0.441 },
    baselines: {
      one_rule: { roc_auc: 0.646, capture_at_20: 0.353 },
      logistic_regression: { roc_auc: 0.85, capture_at_20: 0.426 },
    },
    grade_bands: { A: { min_score: 76 }, B: { min_score: 26 }, C: { min_score: 0 } },
    limits: [],
    ...overrides,
  };
}

describe("captureRows", () => {
  it("puts the shipped model first and marks exactly one row as shipping", () => {
    const rows = captureRows(info());
    expect(rows[0].approach).toBe("This model");
    expect(rows.filter((row) => row.shipping)).toHaveLength(1);
  });

  it("sorts by capture, highest first", () => {
    const rows = captureRows(info());
    const values = rows.map((row) => row.capture);
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  it("gives each baseline a readable name instead of a JSON key", () => {
    const names = captureRows(info()).map((row) => row.approach);
    expect(names).toContain("One rule: time on site");
    expect(names).toContain("Logistic regression");
    expect(names).not.toContain("one_rule");
  });

  it("leaves out a baseline with no headline metric rather than plotting a zero", () => {
    // A missing number is not a zero. Plotting it at the origin would invent a comparison
    // that says the baseline reached none of the conversions, which is not what was measured.
    const rows = captureRows(
      info({ baselines: { one_rule: { roc_auc: 0.646 }, random: { capture_at_20: 0.2 } } }),
    );
    expect(rows.map((row) => row.approach)).toEqual(["This model", "Random order"]);
  });

  it("survives a card with no baselines at all", () => {
    const rows = captureRows(info({ baselines: {} }));
    expect(rows).toHaveLength(1);
    // The component renders nothing for a single row: one bar is a number, not a comparison.
  });

  it("does not invent a capture value when the shipped model has none", () => {
    // The same rule as for baselines, and it took a failing test to make it true: the first
    // version defaulted the shipped model to 0, which would have drawn it as reaching none
    // of the conversions.
    const rows = captureRows(
      info({ metrics: { roc_auc: 0.8, pr_auc: 0.7, brier: 0.2 } as ModelInfo["metrics"] }),
    );
    expect(rows.some((row) => row.shipping)).toBe(false);
    expect(rows.every((row) => typeof row.capture === "number")).toBe(true);
  });
});
