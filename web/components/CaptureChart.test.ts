/**
 * The charts' data rules (task T-606, extended by D-039).
 *
 * `captureRows` and `gainRows` are separated from their components for one reason: the rule
 * about a missing baseline is a claim about honesty, and a claim about honesty should be
 * checked. The leakage rule is the same kind of claim — the cheating model must appear on the
 * model card's table and must *not* appear in the figure that says what this model beats.
 */

import { describe, expect, it } from "vitest";

import { captureRows } from "./CaptureChart";
import { gainRows, markAt20 } from "./GainChart";
import type { GainPoint, ModelInfo } from "@/lib/api";

function info(overrides: Partial<ModelInfo> = {}): ModelInfo {
  return {
    model_version: "test-1",
    trained_at: "2026-11-21T00:00:00+00:00",
    algorithm: "LightGBM",
    calibration: "none",
    headline: {
      metric: "capture_at_20",
      value: 0.441,
      says: "calling the top 20% of scored leads reaches 44.1% of all conversions",
    },
    features: [],
    excluded_as_leakage: [],
    metrics: { roc_auc: 0.865, pr_auc: 0.805, brier: 0.142, capture_at_20: 0.441 },
    baselines: {
      one_rule: { roc_auc: 0.646, capture_at_20: 0.353 },
      logistic_regression: { roc_auc: 0.85, capture_at_20: 0.426 },
    },
    gain_curve: [],
    grade_bands: { A: { min_score: 76 }, B: { min_score: 26 }, C: { min_score: 0 } },
    limits: [],
    ...overrides,
  };
}

/** Deciles of 100 leads each, reaching the given cumulative shares. */
function curve(shares: number[]): GainPoint[] {
  return shares.map((share, index) => ({
    decile: index + 1,
    leads: 100,
    conversions: 10,
    conversion_rate: 0.1,
    lift: 1,
    cumulative_capture: share,
  }));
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
    expect(names).toContain("A spreadsheet sorted by time on site");
    expect(names).toContain("A simple linear model");
    expect(names).not.toContain("one_rule");
  });

  it("leaves out a baseline with no headline metric rather than plotting a zero", () => {
    // A missing number is not a zero. Plotting it at the origin would invent a comparison
    // that says the baseline reached none of the conversions, which is not what was measured.
    const rows = captureRows(
      info({ baselines: { one_rule: { roc_auc: 0.646 }, random: { capture_at_20: 0.2 } } }),
    );
    expect(rows.map((row) => row.approach)).toEqual([
      "This model",
      "Calling in random order",
    ]);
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
    const rows = captureRows(info({ metrics: { roc_auc: 0.8, pr_auc: 0.7, brier: 0.2 } }));
    expect(rows.some((row) => row.shipping)).toBe(false);
    expect(rows.every((row) => typeof row.capture === "number")).toBe(true);
  });

  it("treats an explicit null the same as an absent metric", () => {
    // The API sends null for an unmeasured metric. Before D-039 it sent 0.0, which made this
    // distinction unobservable and every guard in the app unreachable.
    const rows = captureRows(
      info({ baselines: { one_rule: { capture_at_20: null }, random: { capture_at_20: 0.2 } } }),
    );
    expect(rows.map((row) => row.approach)).toEqual([
      "This model",
      "Calling in random order",
    ]);
  });

  it("keeps the leakage row out of the comparison figure", () => {
    // It scores highest, so plotting it would draw a model that cannot be shipped as the
    // winner of the comparison this chart exists to make. The model card's table shows it,
    // labelled and captioned; that is the figure it belongs in.
    const rows = captureRows(
      info({
        baselines: {
          one_rule: { capture_at_20: 0.353 },
          lightgbm_leakage: { capture_at_20: 0.515 },
        },
      }),
    );
    const names = rows.map((row) => row.approach);
    expect(names).not.toContain("The same model, allowed to cheat");
    expect(rows.every((row) => row.capture <= 0.441)).toBe(true);
  });
});

describe("gainRows", () => {
  it("starts at the origin so the first segment is not implied", () => {
    const rows = gainRows(info({ gain_curve: curve([0.25, 0.45, 0.6, 0.7, 0.8, 0.86, 0.91, 0.95, 0.98, 1]) }));
    expect(rows[0]).toMatchObject({ called: 0, reached: 0 });
  });

  it("puts the random reference on the diagonal", () => {
    const rows = gainRows(info({ gain_curve: curve([0.25, 0.45, 0.6, 0.7, 0.8, 0.86, 0.91, 0.95, 0.98, 1]) }));
    expect(rows.every((row) => row.random === row.called)).toBe(true);
  });

  it("finds the 20% mark, which is the headline by construction", () => {
    const rows = gainRows(info({ gain_curve: curve([0.25, 0.441, 0.6, 0.7, 0.8, 0.86, 0.91, 0.95, 0.98, 1]) }));
    expect(markAt20(rows)?.reached).toBeCloseTo(0.441, 6);
    expect(markAt20(rows)?.leads).toBe(200);
  });

  it("returns nothing when the card has no decile table", () => {
    // An empty curve must render no figure rather than a flat line along the axis.
    expect(gainRows(info({ gain_curve: [] }))).toEqual([]);
  });

  it("truncates rather than dropping an unmeasured decile to zero", () => {
    const points = curve([0.25, 0.45, 0.6]);
    points[2] = { ...points[2], cumulative_capture: null as unknown as number };
    const rows = gainRows(info({ gain_curve: points }));
    expect(rows.map((row) => row.reached)).toEqual([0, 0.25, 0.45]);
  });

  it("orders the curve by decile even when the card does not", () => {
    const points = curve([0.25, 0.45, 0.6]);
    const rows = gainRows(info({ gain_curve: [points[2], points[0], points[1]] }));
    expect(rows.map((row) => row.reached)).toEqual([0, 0.25, 0.45, 0.6]);
  });
});
