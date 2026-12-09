"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ModelInfo } from "@/lib/api";

/**
 * The cumulative gain curve (D-039), which `pages/model-card.md` has required all along as
 * its section 4: "cumulative gain curve with the 20% mark annotated on the line".
 *
 * It could not be built before, because `/model-info` did not expose the card's `decile_lift`
 * table - the ten rows that *are* this curve. Nothing here is computed: each point is one
 * decile the training run measured, and the point at 20% is the headline Capture@20% by
 * construction, which is why the curve and the headline tile can never disagree.
 *
 * Form (dataviz step 1): the job is **a quantity accumulating along an ordered axis**, so a
 * line. Two series, so a legend is present (step 6), and the model line is also directly
 * labelled by the annotation at 20%. The diagonal is the no-model reference - calling a tenth
 * of your leads in random order reaches a tenth of the deals - drawn as a thin dashed line so
 * it reads as a reference rather than as data.
 *
 * Colours come from the tokens, never hex literals: `--color-primary` for the model and
 * `--color-muted-fg` for the reference, which is a text ink and therefore deliberately
 * recessive. The pair is the documented one from docs/08.
 */

export interface GainRow {
  /** Share of the lead list called, 0-1. */
  called: number;
  /** Share of all converters reached by then, 0-1. */
  reached: number;
  /** Where random order would be: equal to `called`. */
  random: number;
  leads: number;
  conversions: number;
}

/** Split from the component so the rule in it can be tested without rendering. */
export function gainRows(info: ModelInfo): GainRow[] {
  const points = info.gain_curve ?? [];
  if (!points.length) return [];

  const total = points.reduce((sum, point) => sum + point.leads, 0);
  if (!total) return [];

  // The curve starts at the origin: nobody called, nobody reached. Without it the first
  // segment would imply the first decile began somewhere above zero.
  const rows: GainRow[] = [
    { called: 0, reached: 0, random: 0, leads: 0, conversions: 0 },
  ];

  let leadsSoFar = 0;
  let conversionsSoFar = 0;
  for (const point of [...points].sort((a, b) => a.decile - b.decile)) {
    // A decile with no `cumulative_capture` is not plotted as a zero - the same rule the
    // bar chart follows. Truncating the curve is honest; dropping it to the axis is not.
    if (typeof point.cumulative_capture !== "number") break;
    leadsSoFar += point.leads;
    conversionsSoFar += point.conversions;
    const called = leadsSoFar / total;
    rows.push({
      called,
      reached: point.cumulative_capture,
      random: called,
      leads: leadsSoFar,
      conversions: conversionsSoFar,
    });
  }

  return rows.length > 1 ? rows : [];
}

/** The point on the curve at the 20% mark, which is the headline. */
export function markAt20(rows: GainRow[]): GainRow | null {
  return rows.find((row) => Math.abs(row.called - 0.2) < 1e-6) ?? null;
}

const asPct = (value: number) => `${Math.round(value * 100)}%`;

export function GainChart({ info }: { info: ModelInfo }) {
  const rows = gainRows(info);
  if (rows.length < 2) return null;
  const mark = markAt20(rows);

  return (
    <figure className="rounded-card border border-border bg-card p-4 shadow-sm">
      <figcaption className="mb-3 text-sm text-muted-fg">
        Call your leads best-scored first, and this is how fast you reach the deals. The
        further the solid line sits above the dashed one, the more the ranking is worth.
        {mark
          ? ` At the 20% mark: calling ${mark.leads.toLocaleString()} leads reaches ${(
              mark.reached * 100
            ).toFixed(1)}% of all the deals.`
          : ""}
      </figcaption>
      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--color-border)" vertical={false} />
            <XAxis
              dataKey="called"
              type="number"
              domain={[0, 1]}
              ticks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
              tickFormatter={asPct}
              tick={{ fill: "var(--color-muted-fg)", fontSize: 12 }}
              axisLine={{ stroke: "var(--color-border)" }}
              tickLine={false}
              label={{
                value: "share of leads called",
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
            />
            {/* The 20% mark, annotated on the line as the page spec asks. */}
            <ReferenceLine
              x={0.2}
              stroke="var(--color-accent)"
              strokeDasharray="3 3"
              label={{
                value: "top 20%",
                position: "top",
                fill: "var(--color-accent)",
                fontSize: 12,
              }}
            />
            {mark ? (
              <ReferenceDot
                x={0.2}
                y={mark.reached}
                r={5}
                fill="var(--color-primary)"
                stroke="var(--color-card)"
                strokeWidth={2}
                label={{
                  value: `${(mark.reached * 100).toFixed(1)}%`,
                  position: "right",
                  fill: "var(--color-body)",
                  fontSize: 13,
                  fontFamily: "var(--font-mono)",
                }}
              />
            ) : null}
            <Tooltip
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--color-border)",
                fontSize: 13,
              }}
              labelFormatter={(value) => `calling the top ${asPct(Number(value))} of leads`}
              formatter={(value, name) => [
                `${(Number(value) * 100).toFixed(1)}% of deals`,
                name === "reached" ? "with this model" : "in random order",
              ]}
            />
            <Legend
              verticalAlign="top"
              height={28}
              formatter={(name) =>
                name === "reached" ? "This model" : "Calling in random order"
              }
            />
            <Line
              type="linear"
              dataKey="random"
              stroke="var(--color-muted-fg)"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="linear"
              dataKey="reached"
              stroke="var(--color-primary)"
              strokeWidth={2}
              dot={{ r: 3, fill: "var(--color-primary)" }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
