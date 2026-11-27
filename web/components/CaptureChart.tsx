"use client";

import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ModelInfo } from "@/lib/api";

/**
 * The project's whole claim as one figure: this model against what it has to beat.
 *
 * Form first (dataviz step 1): the job is **magnitude compared across a few named things**,
 * so a horizontal bar — the names are long, and a horizontal axis lets them be read rather
 * than rotated.
 *
 * Colour second, and from the design system rather than invented: `model-card.md` specifies
 * the model line as `#1E40AF` and the comparison series as `#D97706`. The first attempt used
 * a grey of my own choosing and the palette validator failed it on the chroma floor ("reads
 * gray") and on contrast — the documented pair passes CVD separation at ΔE 32.5 (protan)
 * and 40.8 (normal vision), the chroma floor, and 3:1 contrast against the surface.
 *
 * One honest caveat, recorded rather than hidden: the validator also reports `#1E40AF` as
 * outside its preferred lightness band (L 0.424). That is the brand's primary from docs/08,
 * not a choice made here, and it is not silently changed to make a check pass. The checks
 * that matter for telling marks apart all pass, and every bar is directly labelled with its
 * name and its value, so identity never rests on colour.
 *
 * One series, so no legend box: the heading names it (dataviz step 6).
 */

const BASELINE_LABELS: Record<string, string> = {
  one_rule: "One rule: time on site",
  logistic_regression: "Logistic regression",
  random: "Random order",
};

export interface CaptureRow {
  approach: string;
  capture: number;
  shipping: boolean;
}

/** Split from the component so the rule in it can be tested without rendering. */
export function captureRows(info: ModelInfo): CaptureRow[] {
  const rows: CaptureRow[] = [];
  // The shipped model is held to the same rule as its baselines: a missing metric is left
  // out, not defaulted to zero. The first version of this defaulted to 0, which would have
  // drawn the shipped model as reaching none of the conversions - a fabricated number, and
  // the precise thing the rule below forbids. A test caught the inconsistency.
  if (typeof info.metrics?.capture_at_20 === "number") {
    rows.push({ approach: "This model", capture: info.metrics.capture_at_20, shipping: true });
  }
  for (const [key, baseline] of Object.entries(info.baselines ?? {})) {
    const value = baseline?.capture_at_20;
    // A missing number is not a zero. Plotting it as one would invent a comparison.
    if (typeof value === "number") {
      rows.push({
        approach: BASELINE_LABELS[key] ?? key.replace(/_/g, " "),
        capture: value,
        shipping: false,
      });
    }
  }
  return rows.sort((a, b) => b.capture - a.capture);
}

export function CaptureChart({ info }: { info: ModelInfo }) {
  const rows = captureRows(info);
  // One bar is a number, not a comparison — the figure only earns its place with a baseline.
  if (rows.length < 2) return null;

  const max = Math.max(0.6, ...rows.map((row) => row.capture)) * 1.2;

  return (
    <figure className="rounded-card border border-border bg-card p-4 shadow-sm">
      <figcaption className="mb-3 text-sm text-muted-fg">
        Share of all conversions reached by calling the top 20% of scored leads — this model
        against every baseline the service reports.
      </figcaption>
      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 4, right: 56, bottom: 4, left: 8 }}
            barCategoryGap={10}
          >
            <XAxis
              type="number"
              domain={[0, max]}
              tickFormatter={(value: number) => `${Math.round(value * 100)}%`}
              tick={{ fill: "#475569", fontSize: 12 }}
              axisLine={{ stroke: "#DBEAFE" }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="approach"
              width={170}
              tick={{ fill: "#0F172A", fontSize: 13 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#E9EEF6" }}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid #DBEAFE",
                fontSize: 13,
              }}
              formatter={(value) => [`${(Number(value) * 100).toFixed(1)}%`, "capture @ 20%"]}
            />
            <Bar dataKey="capture" radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {rows.map((row) => (
                <Cell
                  key={row.approach}
                  fill={row.shipping ? "#1E40AF" : "#D97706"}
                />
              ))}
              {/* Direct labels at the data end: the reader should not have to measure a bar
                  against a gridline to read the headline number. */}
              <LabelList
                dataKey="capture"
                position="right"
                formatter={(value) => `${(Number(value) * 100).toFixed(1)}%`}
                style={{ fill: "#0F172A", fontSize: 13, fontFamily: "var(--font-mono)" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
