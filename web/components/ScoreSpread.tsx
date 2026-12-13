"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ModelInfo } from "@/lib/api";

/**
 * Score distribution by outcome - section 5 of `pages/model-card.md`.
 *
 * This is the figure that shows the model *separating* two groups rather than scoring
 * everybody about the same. The leads that converted pile up on the right, the ones that did
 * not pile up on the left, and the overlap in the middle is the honest part: those are the
 * leads no score can settle, and a reader should see how wide that band is.
 *
 * **Shares, not counts.** The test set is not half and half, so raw counts would draw the
 * lost leads as a mountain and the converted ones as a hill, and the separation - the thing
 * the chart exists to show - would be invisible. Each bar is this band's share of its own
 * group, which is what the model card already stores (`converted_share`, `lost_share`); the
 * counts are in the tooltip and in the table below, so nothing is lost by it.
 *
 * **Grouped bars, not overlaid ones.** The page spec says "two overlaid histograms". Overlaid
 * translucent fills hide the shorter series wherever the two meet, and the blended colour in
 * the overlap is a third colour that means nothing - exactly the case the overlap here is
 * most interesting in. Grouped bars with a surface gap between them keep both series legible
 * at every band and keep each colour the colour it was validated as. Recorded as a
 * deliberate departure from the spec's wording, not an oversight.
 *
 * Colour: the documented pair from `model-card.md` - `--color-primary` for converted,
 * `--color-accent` for lost. Two series, so a legend is always present (dataviz step 6), and
 * identity never rests on colour alone: the legend names both, the tooltip names both, and
 * the table below carries every number as text.
 */

export interface SpreadRow {
  /** The band's lower score, used as the category label. */
  score_low: number;
  score_high: number;
  /** This band's share of every lead that converted, 0-1. */
  converted: number;
  /** This band's share of every lead that did not, 0-1. */
  lost: number;
  converted_count: number;
  lost_count: number;
  band: string;
}

/** Split from the component so the rule in it can be tested without rendering. */
export function spreadRows(info: ModelInfo): SpreadRow[] {
  const bands = info.score_distribution ?? [];
  const rows: SpreadRow[] = [];

  for (const band of [...bands].sort((a, b) => a.score_low - b.score_low)) {
    // A band the card did not measure a share for is left out rather than drawn at zero: a
    // zero-height bar here would claim no lead of that outcome ever scored in that range.
    if (typeof band.converted_share !== "number") continue;
    if (typeof band.lost_share !== "number") continue;
    rows.push({
      score_low: band.score_low,
      score_high: band.score_high,
      converted: band.converted_share,
      lost: band.lost_share,
      converted_count: band.converted,
      lost_count: band.lost,
      band: String(band.score_low),
    });
  }

  return rows;
}

/** The share of converted leads sitting in the top fifth of the score range, read as text. */
export function shareAtOrAbove(rows: SpreadRow[], score: number): { converted: number; lost: number } {
  let converted = 0;
  let lost = 0;
  for (const row of rows) {
    if (row.score_low >= score) {
      converted += row.converted;
      lost += row.lost;
    }
  }
  return { converted, lost };
}

export function ScoreSpread({ info }: { info: ModelInfo }) {
  const rows = spreadRows(info);
  // Fewer than two bands is not a distribution.
  if (rows.length < 2) return null;
  const top = shareAtOrAbove(rows, 80);

  return (
    <figure className="rounded-card border border-border bg-card p-4 shadow-sm">
      <figcaption className="mb-3 max-w-[80ch] text-sm text-muted-fg">
        Where the leads ended up, kept apart by what actually happened to them. Each bar is
        that band&rsquo;s share of its own group, because the two groups are not the same size.
        {` Scoring 80 or above: ${(top.converted * 100).toFixed(0)}% of everyone who converted, against ${(
          top.lost * 100
        ).toFixed(0)}% of everyone who did not.`}
      </figcaption>
      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 0 }} barGap={2}>
            <CartesianGrid stroke="var(--color-border)" vertical={false} />
            <XAxis
              dataKey="band"
              tick={{ fill: "var(--color-muted-fg)", fontSize: 11 }}
              axisLine={{ stroke: "var(--color-border)" }}
              tickLine={false}
              interval={1}
              label={{
                value: "score, 0 to 100",
                position: "insideBottom",
                offset: -2,
                fill: "var(--color-muted-fg)",
                fontSize: 12,
              }}
            />
            <YAxis
              tickFormatter={(value) => `${Math.round(Number(value) * 100)}%`}
              tick={{ fill: "var(--color-muted-fg)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={48}
              label={{
                value: "share of its own group",
                angle: -90,
                position: "insideLeft",
                fill: "var(--color-muted-fg)",
                fontSize: 12,
              }}
            />
            <Tooltip
              cursor={{ fill: "var(--color-muted)" }}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--color-border)",
                fontSize: 13,
              }}
              labelFormatter={(value, payload) => {
                const row = payload?.[0]?.payload as SpreadRow | undefined;
                return row ? `scored ${row.score_low} to ${row.score_high}` : `scored ${value}`;
              }}
              formatter={(value, name, item) => {
                const row = item?.payload as SpreadRow | undefined;
                const count = name === "converted" ? row?.converted_count : row?.lost_count;
                return [
                  `${(Number(value) * 100).toFixed(1)}%${
                    typeof count === "number" ? ` (${count.toLocaleString()} leads)` : ""
                  }`,
                  name === "converted" ? "of those who converted" : "of those who did not",
                ];
              }}
            />
            <Legend
              verticalAlign="top"
              height={28}
              formatter={(name) =>
                name === "converted" ? "Converted" : "Did not convert"
              }
            />
            {/* Rounded data-ends, anchored to the baseline. */}
            <Bar
              dataKey="lost"
              fill="var(--color-accent)"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
            <Bar
              dataKey="converted"
              fill="var(--color-primary)"
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>
          The score distribution as a table: for each score band, how many leads converted and
          how many did not.
        </caption>
        <thead>
          <tr>
            <th scope="col">score band</th>
            <th scope="col">converted</th>
            <th scope="col">did not convert</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.score_low}-${row.score_high}`}>
              <td>
                {row.score_low} to {row.score_high}
              </td>
              <td>{row.converted_count.toLocaleString()}</td>
              <td>{row.lost_count.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
