"use client";

import {
  Bar,
  BarChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ModelInfo } from "@/lib/api";

/**
 * Feature importance - section 6 of `pages/model-card.md`: horizontal bar, top 10, sorted,
 * single colour.
 *
 * What it is measuring matters more than the picture. These are **mean absolute SHAP values
 * per source column**, grouped back up from the one-hot columns the pipeline creates, and
 * taken on the training rows. That is a different quantity from LightGBM's own split-count
 * or gain importance, which is what a `feature_importances_` attribute would have given: a
 * column can be split on constantly and move few predictions. The method string is served by
 * the API and rendered below the chart rather than described here, so the chart can never
 * drift from what was actually computed.
 *
 * The absolute value is taken *before* grouping, deliberately. Signed SHAP values are the
 * right thing per lead - that is what the reason strings on `/try` use, where "shorter visit
 * pushed this down" is the point. Summed across leads they cancel, and a column that pushes
 * half the leads up and half down would read as unimportant when it is doing most of the
 * work.
 *
 * Form (dataviz step 1): magnitude across named things, names long, so a horizontal bar.
 * One series, so no legend box - the heading names it (dataviz step 6) - and every bar is
 * directly labelled with its share, which is the one case where a number on every mark is
 * right: there are ten of them and the share is the quantity being read.
 *
 * Single colour, as the spec says: these bars are one measurement of one model, so a second
 * hue would encode a distinction that does not exist.
 */

export interface ImportanceRow {
  column: string;
  label: string;
  share: number;
  mean_abs_shap: number;
}

/** Split from the component so the rule in it can be tested without rendering. */
export function importanceRows(info: ModelInfo, limit = 10): ImportanceRow[] {
  const columns = info.feature_importance?.columns ?? [];
  return [...columns]
    // The API sends them ranked, but sorting here means a reordered payload still draws a
    // sorted chart - the spec's requirement is on the chart, not on the sender.
    .filter((column) => typeof column.share === "number")
    .sort((a, b) => b.share - a.share)
    .slice(0, limit)
    .map((column) => ({
      column: column.column,
      // The business label comes from the API. Falling back to the raw column name keeps a
      // newly added column visible rather than blank.
      label: column.label || column.column,
      share: column.share,
      mean_abs_shap: column.mean_abs_shap,
    }));
}

export function ImportanceChart({ info }: { info: ModelInfo }) {
  const rows = importanceRows(info);
  if (!rows.length) return null;
  const importance = info.feature_importance;
  const shown = rows.reduce((sum, row) => sum + row.share, 0);
  const total = info.feature_importance?.columns.length ?? rows.length;

  return (
    <figure className="rounded-card border border-border bg-card p-4 shadow-sm">
      <figcaption className="mb-3 max-w-[80ch] text-sm text-muted-fg">
        What the model actually leans on, measured across every scored lead.
        {total > rows.length
          ? ` These ${rows.length} of ${total} details account for ${(shown * 100).toFixed(0)}% of its attention.`
          : ""}{" "}
        A detail near the top moves scores a lot; one near the bottom rarely changes an answer.
      </figcaption>
      <div className="w-full" style={{ height: rows.length * 34 + 48 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 4, right: 56, bottom: 20, left: 8 }}
            barCategoryGap={6}
          >
            <XAxis
              type="number"
              domain={[0, Math.max(...rows.map((row) => row.share)) * 1.15]}
              tickFormatter={(value) => `${Math.round(Number(value) * 100)}%`}
              tick={{ fill: "var(--color-muted-fg)", fontSize: 12 }}
              axisLine={{ stroke: "var(--color-border)" }}
              tickLine={false}
              label={{
                value: "share of the model's total attention",
                position: "insideBottom",
                offset: -8,
                fill: "var(--color-muted-fg)",
                fontSize: 12,
              }}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={180}
              tick={{ fill: "var(--color-body)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "var(--color-muted)" }}
              contentStyle={{
                borderRadius: 8,
                border: "1px solid var(--color-border)",
                fontSize: 13,
              }}
              formatter={(value, _name, item) => {
                const row = item?.payload as ImportanceRow | undefined;
                return [
                  `${(Number(value) * 100).toFixed(1)}% of the total`,
                  row ? row.column : "share",
                ];
              }}
            />
            <Bar
              dataKey="share"
              fill="var(--color-primary)"
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="share"
                position="right"
                formatter={(value: unknown) => `${(Number(value) * 100).toFixed(1)}%`}
                style={{
                  fill: "var(--color-body)",
                  fontSize: 12,
                  fontFamily: "var(--font-mono)",
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {importance ? (
        <p className="mt-2 max-w-[80ch] text-xs text-muted-fg">
          Measured as {importance.method}, on {importance.fitted_on}. The raw column names are
          in the list further down this page.
        </p>
      ) : null}
      <table className="sr-only">
        <caption>Feature importance as a table, highest first.</caption>
        <thead>
          <tr>
            <th scope="col">detail</th>
            <th scope="col">raw column</th>
            <th scope="col">share of total attention</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.column}>
              <td>{row.label}</td>
              <td>{row.column}</td>
              <td>{(row.share * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
