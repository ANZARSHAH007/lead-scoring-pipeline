"use client";

import { useCallback, useEffect, useState } from "react";

import { api, type ModelInfo } from "@/lib/api";
import {
  approachFor,
  formatMetric,
  labelFor,
  METRIC_GLOSS,
  METRIC_LABEL,
} from "@/lib/labels";
import { Band, GradeChip, ServiceDown, Skeleton, StatTile } from "@/components/ui";
import { CaptureChart } from "@/components/CaptureChart";
import { GainChart } from "@/components/GainChart";
import { ImportanceChart } from "@/components/ImportanceChart";
import { ReliabilityChart } from "@/components/ReliabilityChart";
import { ScoreSpread } from "@/components/ScoreSpread";

/* Order is `design-system/.../pages/model-card.md`'s, and the reasoning there is the point:
   a sceptic's first question is "compared to what?", so the baselines come before any
   chart; the second is "does 70 mean 70%?"; the limits come last and are never collapsed.

   Nothing on this page is recomputed. Every figure is read from `/model-info`, which reads
   the model card, which one training run wrote. */

/** The four metrics docs/02 requires in the table, in its column order. */
const METRIC_COLUMNS = ["roc_auc", "pr_auc", "brier", "capture_at_20"] as const;

/** The card's five measured approaches, in the order docs/02 lays them out: worst first, the
 *  shipped model fourth, the cheating model last so it reads as a warning, not a result. */
const ROW_ORDER = [
  "random",
  "one_rule",
  "logistic_regression",
  "lightgbm_shipped",
  "lightgbm_leakage",
];

const MUST_NOT = [
  "Do not discard a lead automatically. The model ranks; a person decides who to call.",
  "Do not use it on a different population. It was fitted on one education provider's web leads. Another business needs its own measurement.",
  "Do not read it as a judgement about a person. A score is a prediction about a conversion event, and nothing more.",
  "Do not quote the cheating row as the model's accuracy. Those columns do not exist when a lead arrives.",
];

export default function ModelCardPage() {
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [down, setDown] = useState<string | null>(null);

  /** As on /rank: both branches run after the request settles, so the effect itself never
   *  sets state synchronously. */
  const load = useCallback(() => {
    api
      .modelInfo()
      .then((body) => {
        setInfo(body);
        setDown(null);
      })
      .catch((error: unknown) =>
        setDown(error instanceof Error ? error.message : String(error)),
      );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (down) {
    return (
      <>
        <h1 className="text-3xl font-semibold">Model card</h1>
        <p className="mt-2 text-muted-fg">
          Every number on this page is read from the scoring service. None of it is worked out
          here.
        </p>
        <div className="mt-6">
          {/* "model metrics unavailable" with the reason — never blank panels or zeros. */}
          <ServiceDown detail={down} onRetry={load} />
        </div>
      </>
    );
  }

  if (!info) {
    return (
      <>
        <h1 className="text-3xl font-semibold">Model card</h1>
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-[104px]" />
          ))}
        </div>
        <Skeleton className="mt-6 h-64" />
      </>
    );
  }

  const measured: Record<string, ModelInfo["metrics"]> = {
    lightgbm_shipped: info.metrics,
    ...(info.baselines ?? {}),
  };
  // Card order first, then anything the card gained that this page has not been told about,
  // so a new approach appears rather than being silently dropped.
  const names = [
    ...ROW_ORDER.filter((name) => name in measured),
    ...Object.keys(measured).filter((name) => !ROW_ORDER.includes(name)),
  ];
  const testedOn = info.gain_curve?.reduce((sum, point) => sum + point.leads, 0) ?? 0;

  return (
    <>
      <h1 className="text-3xl font-semibold">Model card</h1>
      <p className="mt-2 max-w-[70ch] text-muted-fg">
        What this model is, how well it does its job, and what it must not be used for. Every
        number here is read from the scoring service — none of it is worked out on this page.
      </p>

      {/* 1. Version and date first, so a screenshot of this page is attributable. */}
      <p className="tnum mt-4 text-sm text-muted-fg">
        version <span className="font-semibold text-body">{info.model_version}</span> ·
        trained {String(info.trained_at).slice(0, 10)}
        {/* No substituted model name: a blank `algorithm` used to be replaced with the
            string "LightGBM" on a page that promises nothing is invented here (D-039). */}
        {info.algorithm ? <> · {info.algorithm}</> : null}
      </p>

      {info.headline ? (
        <p className="mt-4 max-w-[60ch] rounded-card border-l-[3px] border-primary bg-card px-4 py-3 text-base shadow-sm">
          In one sentence: <span className="font-semibold">{info.headline.says}</span>.
        </p>
      ) : null}

      <Band>Measured once on leads it had never seen</Band>
      <p className="mb-3 max-w-[70ch] text-sm text-muted-fg">
        {testedOn
          ? `${testedOn.toLocaleString()} leads were held back during training and opened exactly once, at the end. `
          : "The leads below were held back during training and opened exactly once, at the end. "}
        That is what makes these numbers a result rather than a practice score.
      </p>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {METRIC_COLUMNS.map((key) => (
          <StatTile
            key={key}
            label={METRIC_LABEL[key] ?? key}
            value={formatMetric(key, info.metrics?.[key])}
            hint={METRIC_GLOSS[key]}
          />
        ))}
      </div>

      {/* 2. Baselines before any chart: "compared to what?" is the first question. */}
      <Band>Compared with the alternatives</Band>
      <div className="overflow-x-auto rounded-card border border-border bg-card shadow-sm">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">
            Every approach that was measured, on all four metrics. The last row uses columns
            that are not available when a lead arrives and cannot be shipped.
          </caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-fg">
              <th scope="col" className="px-4 py-2">approach</th>
              {METRIC_COLUMNS.map((key) => (
                <th key={key} scope="col" className="px-4 py-2 text-right">
                  {METRIC_LABEL[key] ?? key}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {names.map((name) => {
              const approach = approachFor(name);
              const shipped = name === "lightgbm_shipped";
              return (
                <tr
                  key={name}
                  className={`border-b border-border/60 ${shipped ? "bg-muted" : ""} ${
                    approach.leakage ? "border-l-[3px] border-l-accent" : ""
                  }`}
                >
                  <td className={`px-4 py-2 ${shipped ? "font-semibold" : ""}`}>
                    {approach.label}
                    {approach.note ? (
                      <span className="block max-w-[34ch] text-xs text-muted-fg">
                        {approach.note}
                      </span>
                    ) : null}
                  </td>
                  {/* A metric the card does not carry reads "not measured". Since D-039 the
                      API sends null for one rather than 0.0, so this branch is reachable
                      instead of being decoration. */}
                  {METRIC_COLUMNS.map((key) => (
                    <td key={key} className="tnum px-4 py-2 text-right align-top">
                      {formatMetric(key, measured[name]?.[key])}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[70ch] text-sm text-muted-fg">
        The spreadsheet row is the bar that matters, because sorting by time on site is what
        the alternative to this model actually is. The last row is kept on purpose and must
        never be quoted: it is the same model allowed to read columns a rep fills in{" "}
        <em>after</em> contacting a lead, and the gap between it and the shipped model is how
        much accuracy those columns fake.
      </p>

      <div className="mt-6">
        <CaptureChart info={info} />
      </div>

      {/* 3. The reliability curve, because "does 70 mean 70%?" is the second question. */}
      <Band>How honest the percentages are</Band>
      <p className="max-w-[70ch] text-sm text-muted-fg">
        A score of 76 is meant to mean roughly a 76% chance of converting, not just &ldquo;high&rdquo;.{" "}
        {info.calibration === "none" ? (
          <>
            Three ways of adjusting the percentages were measured during training and{" "}
            <span className="font-semibold">none of them improved on the raw model</span>, so
            no adjustment is applied. The figure to read is{" "}
            {METRIC_LABEL.brier ?? "percentage accuracy"}:{" "}
            <span className="tnum font-semibold">
              {formatMetric("brier", info.metrics?.brier)}
            </span>{" "}
            — {METRIC_GLOSS.brier}.
          </>
        ) : (
          <>
            The percentages are adjusted using{" "}
            <span className="font-semibold">{info.calibration}</span> fitted during training,
            because it measured closer to reality than the raw model.
          </>
        )}
      </p>

      <div className="mt-4">
        {/* The figure behind the paragraph above. Null until a retrain writes the card's
            reliability table, so an older card degrades to the prose rather than breaking. */}
        <ReliabilityChart info={info} />
      </div>

      {/* 4. The cumulative gain curve. It could not be drawn until the API exposed the
             card's decile table (D-039). */}
      <Band>How much sooner you reach the deals</Band>
      <GainChart info={info} />

      {/* 5. Score distribution by outcome. */}
      <Band>Where the scores landed, and what happened next</Band>
      <ScoreSpread info={info} />

      {/* 6. Feature importance, top 10, sorted, single colour. */}
      <Band>What the model leans on</Band>
      <ImportanceChart info={info} />

      {/* 7. The actual cut-offs, read from /model-info. */}
      <Band>Grades</Band>
      <div className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ["A", "the best-scoring 20% — call these first"],
            ["B", "the next 30% — worth a call when there is time"],
            ["C", "the rest — leave to email"],
          ] as const
        ).map(([grade, share]) => {
          const from = info.grade_bands?.[grade]?.min_score ?? 0;
          const upper =
            grade === "A"
              ? 100
              : grade === "B"
                ? (info.grade_bands?.A?.min_score ?? 100) - 1
                : (info.grade_bands?.B?.min_score ?? 1) - 1;
          return (
            <div
              key={grade}
              className="animate-rise rounded-card border border-border bg-card p-4 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <GradeChip grade={grade} />
                <span className="tnum text-lg font-semibold">
                  {from}–{upper}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-fg">{share}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-3 max-w-[70ch] text-sm text-muted-fg">
        These cut-offs were worked out during training and stored with the model. This page
        reads them; it does not know them, so retraining moves them here without anybody
        editing this screen.
      </p>

      <Band>What it looks at, and what it is not allowed to</Band>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 border-0 p-0 text-sm font-semibold text-body">
            It uses these {info.features.length} details
          </h3>
          <p className="mb-2 max-w-[40ch] text-xs text-muted-fg">
            All of them are known the moment a lead arrives.
          </p>
          <ul className="space-y-1 text-sm">
            {info.features.map((name) => (
              <li key={name} className="flex flex-wrap items-baseline gap-x-2">
                <span>{labelFor(name)}</span>
                <code className="font-mono text-xs text-muted-fg">{name}</code>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 border-0 p-0 text-sm font-semibold text-body">
            It is banned from these {info.excluded_as_leakage.length}
          </h3>
          <p className="mb-2 max-w-[40ch] text-xs text-muted-fg">
            Your team fills these in <em>after</em> contacting a lead, so using them would mean
            predicting the past — the model would look brilliant in testing and be useless on
            a lead that just arrived.
          </p>
          <ul className="space-y-1 font-mono text-xs text-muted-fg">
            {info.excluded_as_leakage.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      </div>

      {info.limits?.length ? (
        <>
          <Band>Limits, as the model card records them</Band>
          <ul className="space-y-3 text-sm text-muted-fg">
            {info.limits.map((limit, index) => (
              <li key={`${index}-${limit.slice(0, 24)}`} className="max-w-[80ch] border-l-[3px] border-border pl-3">
                {limit}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* 8. Last, as the page spec requires, and never collapsed behind an expander. */}
      <Band>What this model must not be used for</Band>
      <ul className="space-y-3 text-sm">
        {MUST_NOT.map((line) => (
          <li key={line} className="max-w-[80ch] border-l-[3px] border-destructive/40 pl-3">
            {line}
          </li>
        ))}
      </ul>
    </>
  );
}
