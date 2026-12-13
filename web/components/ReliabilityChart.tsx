"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ModelInfo } from "@/lib/api";

/**
 * The reliability curve - section 3 of `pages/model-card.md`, and the answer to the second
 * question a reader has: **"does 70 mean 70%?"**
 *
 * It is the one figure that justifies the word "percentage" anywhere in this app. Each point
 * is one bin of the test set: the average percentage the model promised those leads, against
 * the share of them that actually converted. A model whose promises are honest sits on the
 * diagonal. The gap from the diagonal is the error, and it is readable by eye without
 * knowing what a Brier score is.
 *
 * This is also the evidence behind `calibration: "none"`. Three calibrators were measured
 * out-of-fold during training and none beat the raw model (D-020); a reader is entitled to
 * see why that was allowed, and this curve is the reason.
 *
 * Form (dataviz step 1): two paired quantities along an ordered axis, so a line with visible
 * points. Equal axes and a 0-1 range on both, as the page spec requires - an unequal axis
 * would flatter or exaggerate the gap, which on this particular chart would be a lie about
 * the model's honesty. The diagonal is the reference, drawn thin and dashed in a text ink
 * (`--color-muted-fg`) so it reads as the ideal rather than as a second measurement.
 *
 * **An empty bin is dropped, never plotted as zero.** The API sends `null` for a bin no lead
 * landed in (NaN is not valid JSON), and a zero there would draw a point claiming the model
 * promised something and delivered nothing.
 */

export interface ReliabilityRow {
  /** Average percentage the model gave the leads in this bin, 0-1. */
  promised: number;
  /** Share of those leads that actually converted, 0-1. */
  observed: number;
  /** Where an honest model would sit: equal to `promised`. */
  perfect: number;
  leads: number;
  bin_low: number;
  bin_high: number;
}

/** Split from the component so the rule in it can be tested without rendering. */
export function reliabilityRows(info: ModelInfo): ReliabilityRow[] {
  const points = info.reliability ?? [];
  const rows: ReliabilityRow[] = [];

  for (const point of [...points].sort((a, b) => a.bin_low - b.bin_low)) {
    // A bin with no leads has no observed rate. Both halves of the pair have to be real
    // numbers for the point to mean anything.
    if (typeof point.mean_predicted !== "number") continue;
    if (typeof point.observed_rate !== "number") continue;
    if (!point.leads) continue;
    rows.push({
      promised: point.mean_predicted,
      observed: point.observed_rate,
      perfect: point.mean_predicted,
      leads: point.leads,
      bin_low: point.bin_low,
      bin_high: point.bin_high,
    });
  }

  return rows;
}

/** The bin whose promise was furthest from what happened - the honest worst case to quote. */
export function widestGap(rows: ReliabilityRow[]): ReliabilityRow | null {
  let worst: ReliabilityRow | null = null;
  for (const row of rows) {
    const gap = Math.abs(row.promised - row.observed);
    if (!worst || gap > Math.abs(worst.promised - worst.observed)) worst = row;
  }
  return worst;
}

const asPct = (value: number) => `${Math.round(value * 100)}%`;

export function ReliabilityChart({ info }: { info: ModelInfo }) {
  const rows = reliabilityRows(info);
  // One point is not a curve, and a curve is the claim being made here.
  if (rows.length < 2) return null;
  const worst = widestGap(rows);

  return (
    <figure className="rounded-card border border-border bg-card p-4 shadow-sm">
      <figcaption className="mb-3 max-w-[80ch] text-sm text-muted-fg">
        Every lead the model scored, grouped by the percentage it promised. The closer the
        solid line sits to the dashed one, the closer &ldquo;76&rdquo; is to a real 76% chance.
        {worst
          ? ` Its worst group: it promised ${(worst.promised * 100).toFixed(0)}% and ${(
              worst.observed * 100
            ).toFixed(0)}% converted.`
          : ""}
      </figcaption>
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 20, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--color-border)" />
            <XAxis
              dataKey="promised"
              type="number"
              domain={[0, 1]}
              ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
              tickFormatter={asPct}
              tick={{ fill: "var(--color-muted-fg)", fontSize: 12 }}
              axisLine={{ stroke: "var(--color-border)" }}
              tickLine={false}
              label={{
                value: "percentage the model promised",
                position: "insideBottom",
                offset: -2,
                fill: "var(--color-muted-fg)",
                fontSize: 12,
              }}
            />
            <YAxis
              type="number"
              domain={[0, 1]}
              ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
              tickFormatter={asPct}
              tick={{ fill: "var(--color-muted-fg)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={48}
              label={{
                value: "share that converted",
                angle: -90,
                position: "insideLeft",
                fill: "var(--color-muted-fg)",
                fontSize: 12,
              }}
            />
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--color-border)",
                fontSize: 13,
              }}
              labelFormatter={(value) => `promised about ${asPct(Number(value))}`}
              formatter={(value, name, item) => {
                const leads = (item?.payload as ReliabilityRow | undefined)?.leads;
                if (name === "perfect") return [asPct(Number(value)), "an honest model"];
                return [
                  `${(Number(value) * 100).toFixed(1)}% converted${
                    leads ? ` of ${leads.toLocaleString()} leads` : ""
                  }`,
                  "what happened",
                ];
              }}
            />
            <Legend
              verticalAlign="top"
              height={28}
              formatter={(name) =>
                name === "observed" ? "What actually happened" : "A perfectly honest model"
              }
            />
            <Line
              type="linear"
              dataKey="perfect"
              stroke="var(--color-muted-fg)"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="observed"
              stroke="var(--color-primary)"
              strokeWidth={2}
              dot={{ r: 4, fill: "var(--color-primary)" }}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {/* The figure's own numbers as text, so the content does not depend on seeing it. */}
      <table className="sr-only">
        <caption>
          The reliability curve as a table: for each group of leads, the percentage the model
          promised and the share that converted.
        </caption>
        <thead>
          <tr>
            <th scope="col">score range</th>
            <th scope="col">leads</th>
            <th scope="col">promised</th>
            <th scope="col">converted</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.bin_low}-${row.bin_high}`}>
              <td>
                {asPct(row.bin_low)} to {asPct(row.bin_high)}
              </td>
              <td>{row.leads.toLocaleString()}</td>
              <td>{(row.promised * 100).toFixed(1)}%</td>
              <td>{(row.observed * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
