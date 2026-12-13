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
import { importanceRows } from "./ImportanceChart";
import { reliabilityRows, widestGap } from "./ReliabilityChart";
import { shareAtOrAbove, spreadRows } from "./ScoreSpread";
import type {
  GainPoint,
  ImportantColumn,
  ModelInfo,
  ReliabilityPoint,
  ScoreBand,
} from "@/lib/api";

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
    reliability: [],
    score_distribution: [],
    feature_importance: null,
    grade_bands: { A: { min_score: 76 }, B: { min_score: 26 }, C: { min_score: 0 } },
    limits: [],
    ...overrides,
  };
}

/** Reliability bins of width 0.1, from [promised, observed, leads] triples. An entry whose
 *  promised or observed value is null is an empty bin, which the API really does send. */
function bins(
  entries: Array<[number | null, number | null, number]>,
): ReliabilityPoint[] {
  return entries.map(([mean_predicted, observed_rate, leads], index) => ({
    bin_low: index / 10,
    bin_high: (index + 1) / 10,
    leads,
    mean_predicted,
    observed_rate,
  }));
}

/** Score bands of width 50, from [converted, lost] counts, shares worked out across them. */
function bands(counts: Array<[number, number]>): ScoreBand[] {
  const convertedTotal = counts.reduce((sum, [converted]) => sum + converted, 0);
  const lostTotal = counts.reduce((sum, [, lost]) => sum + lost, 0);
  return counts.map(([converted, lost], index) => ({
    score_low: index * 50,
    score_high: index * 50 + 50,
    converted,
    lost,
    converted_share: convertedTotal ? converted / convertedTotal : 0,
    lost_share: lostTotal ? lost / lostTotal : 0,
  }));
}

/** Importance rows from [column, share] pairs, ranked in the order given. */
function columns(pairs: Array<[string, number]>): ImportantColumn[] {
  return pairs.map(([column, share], index) => ({
    column,
    label: `label for ${column}`,
    mean_abs_shap: share,
    share,
    rank: index + 1,
  }));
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

describe("reliabilityRows", () => {
  it("drops a bin no lead landed in rather than plotting it at zero", () => {
    const rows = reliabilityRows(
      info({ reliability: bins([[0.05, 0.06, 400], [null, null, 0], [0.25, 0.3, 200]]) }),
    );
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.promised)).toEqual([0.05, 0.25]);
  });

  it("drops a bin whose observed rate is missing even when it has leads", () => {
    // A measured promise with no measured outcome is half a point, and half a point on this
    // chart is a claim about the model's honesty that nobody measured.
    const rows = reliabilityRows(info({ reliability: bins([[0.4, null, 120]]) }));
    expect(rows).toEqual([]);
  });

  it("sorts by bin, lowest score first, whatever order the API sent", () => {
    const sent = bins([[0.05, 0.06, 10], [0.15, 0.2, 10], [0.25, 0.4, 10]]).reverse();
    const rows = reliabilityRows(info({ reliability: sent }));
    expect(rows.map((row) => row.bin_low)).toEqual([0, 0.1, 0.2]);
  });

  it("puts the honest reference exactly on the promise, so the diagonal is the promise", () => {
    const rows = reliabilityRows(info({ reliability: bins([[0.45, 0.2, 50]]) }));
    expect(rows[0].perfect).toBe(rows[0].promised);
    expect(rows[0].perfect).not.toBe(rows[0].observed);
  });

  it("returns nothing when the card carries no reliability table", () => {
    expect(reliabilityRows(info())).toEqual([]);
  });
});

describe("widestGap", () => {
  it("finds the bin furthest from its promise, in either direction", () => {
    const rows = reliabilityRows(
      info({ reliability: bins([[0.1, 0.12, 10], [0.5, 0.2, 10], [0.9, 0.95, 10]]) }),
    );
    // The middle bin is out by 30 points; over-promising and under-promising both count.
    expect(widestGap(rows)?.promised).toBe(0.5);
  });

  it("is null for an empty curve rather than throwing", () => {
    expect(widestGap([])).toBeNull();
  });
});

describe("spreadRows", () => {
  it("keeps the counts alongside the shares, so the tooltip can state real numbers", () => {
    const rows = spreadRows(info({ score_distribution: bands([[2, 98], [98, 2]]) }));
    expect(rows[0].converted_count).toBe(2);
    expect(rows[0].lost_count).toBe(98);
    expect(rows[0].converted).toBeCloseTo(0.02, 6);
    expect(rows[0].lost).toBeCloseTo(0.98, 6);
  });

  it("sorts by score, lowest band first", () => {
    const sent = bands([[1, 9], [9, 1]]).reverse();
    const rows = spreadRows(info({ score_distribution: sent }));
    expect(rows.map((row) => row.score_low)).toEqual([0, 50]);
  });

  it("returns nothing when the card carries no distribution", () => {
    expect(spreadRows(info())).toEqual([]);
  });
});

describe("shareAtOrAbove", () => {
  it("adds up the bands at or above a score, for each outcome separately", () => {
    const rows = spreadRows(info({ score_distribution: bands([[2, 98], [98, 2]]) }));
    const top = shareAtOrAbove(rows, 50);
    expect(top.converted).toBeCloseTo(0.98, 6);
    expect(top.lost).toBeCloseTo(0.02, 6);
  });

  it("counts no band when the cut-off is above every band", () => {
    const rows = spreadRows(info({ score_distribution: bands([[2, 98], [98, 2]]) }));
    expect(shareAtOrAbove(rows, 200)).toEqual({ converted: 0, lost: 0 });
  });
});

describe("importanceRows", () => {
  it("sorts by share even when the API sends them out of order", () => {
    const sent = columns([["a", 0.1], ["b", 0.4], ["c", 0.25]]);
    const rows = importanceRows(info({ feature_importance: { method: "m", fitted_on: "f", columns: sent } }));
    expect(rows.map((row) => row.column)).toEqual(["b", "c", "a"]);
  });

  it("shows at most ten, which is what the page spec asks for", () => {
    const many = columns(
      Array.from({ length: 14 }, (_, index) => [`col-${index}`, (14 - index) / 100] as [string, number]),
    );
    const rows = importanceRows(info({ feature_importance: { method: "m", fitted_on: "f", columns: many } }));
    expect(rows).toHaveLength(10);
    expect(rows[0].column).toBe("col-0");
  });

  it("falls back to the raw column name rather than drawing a nameless bar", () => {
    const rows = importanceRows(
      info({
        feature_importance: {
          method: "m",
          fitted_on: "f",
          columns: [{ column: "Lead Origin", label: "", mean_abs_shap: 0.2, share: 0.2, rank: 1 }],
        },
      }),
    );
    expect(rows[0].label).toBe("Lead Origin");
  });

  it("returns nothing when the card carries no importance block", () => {
    // Cards written before D-039 have none. The section disappears; it does not draw empty.
    expect(importanceRows(info())).toEqual([]);
  });
});
