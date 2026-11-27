"use client";

import { useEffect, useState } from "react";

import { api, type ModelInfo } from "@/lib/api";
import { Band, GradeChip, ServiceDown, Skeleton, StatTile } from "@/components/ui";
import { CaptureChart } from "@/components/CaptureChart";

/* Order is `design-system/.../pages/model-card.md`'s, and the reasoning there is the point:
   a sceptic's first question is "compared to what?", so the baselines come before any
   chart; the second is "does 70 mean 70%?"; the limits come last and are never collapsed.

   Nothing on this page is recomputed. Every figure is read from `/model-info`, which reads
   the model card, which one training run wrote. */

const BASELINE_LABELS: Record<string, string> = {
  one_rule: "One rule: time on site",
  logistic_regression: "Logistic regression",
  random: "Random order",
};

const MUST_NOT = [
  "Do not discard a lead automatically. The model ranks; a person decides who to call.",
  "Do not use it on a different population. It was fitted on one education provider's web leads. Another business needs its own measurement.",
  "Do not read it as a judgement about a person. A score is a prediction about a conversion event, and nothing more.",
  "Do not quote the leakage row as the model's accuracy. Those columns do not exist when a lead arrives.",
];

export default function ModelCardPage() {
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [down, setDown] = useState<string | null>(null);

  useEffect(() => {
    api
      .modelInfo()
      .then(setInfo)
      .catch((error: unknown) =>
        setDown(error instanceof Error ? error.message : String(error)),
      );
  }, []);

  if (down) {
    return (
      <>
        <h1 className="text-3xl font-semibold">Model card</h1>
        <p className="mt-2 text-muted-fg">
          Everything here is read from the API. No metric on this page is recomputed.
        </p>
        <div className="mt-6">
          {/* "model metrics unavailable" with the reason — never blank panels or zeros. */}
          <ServiceDown detail={down} />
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
            <Skeleton key={index} className="h-[92px]" />
          ))}
        </div>
      </>
    );
  }

  const rows = [
    {
      name: "The shipped model",
      roc: info.metrics.roc_auc,
      capture: info.metrics.capture_at_20,
      shipped: true,
      note: undefined as string | undefined,
    },
    ...Object.entries(info.baselines ?? {}).map(([key, baseline]) => ({
      name: BASELINE_LABELS[key] ?? key.replace(/_/g, " "),
      roc: baseline?.roc_auc,
      capture: baseline?.capture_at_20,
      shipped: false,
      note: undefined as string | undefined,
    })),
  ];

  return (
    <>
      <h1 className="text-3xl font-semibold">Model card</h1>
      <p className="mt-2 text-muted-fg">
        Everything here is read from the API. No metric on this page is recomputed.
      </p>

      {/* 1. Version and date first, so a screenshot of this page is attributable. */}
      <p className="tnum mt-4 text-sm text-muted-fg">
        version <span className="font-semibold text-body">{info.model_version}</span> ·
        trained {String(info.trained_at).slice(0, 10)} · {info.algorithm || "LightGBM"}
      </p>

      <Band>Measured once on the held-out leads</Band>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="capture @ top 20%"
          value={`${(info.metrics.capture_at_20 * 100).toFixed(1)}%`}
        />
        <StatTile label="ROC-AUC" value={info.metrics.roc_auc.toFixed(3)} />
        <StatTile label="PR-AUC" value={info.metrics.pr_auc.toFixed(3)} />
        <StatTile label="Brier — lower is better" value={info.metrics.brier.toFixed(3)} />
      </div>

      {/* 2. Baselines before any chart: "compared to what?" is the first question. */}
      <Band>Against the baselines</Band>
      <div className="overflow-x-auto rounded-card border border-border bg-card shadow-sm">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">
            The shipped model and each baseline, on ROC-AUC and capture at the top 20%.
          </caption>
          <thead>
            <tr className="border-b border-border text-left font-mono text-xs text-muted-fg">
              <th scope="col" className="px-4 py-2">approach</th>
              <th scope="col" className="px-4 py-2 text-right">ROC-AUC</th>
              <th scope="col" className="px-4 py-2 text-right">capture @ 20%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.name}
                className={`border-b border-border/60 ${row.shipped ? "bg-muted/60" : ""}`}
              >
                <td className={`px-4 py-2 ${row.shipped ? "font-semibold" : ""}`}>
                  {row.name}
                </td>
                {/* A metric that is null in the card reads "not measured" — never a
                    fabricated number. */}
                <td className="tnum px-4 py-2 text-right">
                  {typeof row.roc === "number" ? row.roc.toFixed(3) : "not measured"}
                </td>
                <td className="tnum px-4 py-2 text-right">
                  {typeof row.capture === "number"
                    ? `${(row.capture * 100).toFixed(1)}%`
                    : "not measured"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted-fg">
        The one-rule baseline is a spreadsheet sorted by time on site. It is the bar that
        matters, because it is what the alternative actually is.
      </p>

      <div className="mt-6">
        <CaptureChart info={info} />
      </div>

      {/* 7. The actual cut-offs, read from /model-info. */}
      <Band>Grades</Band>
      <div className="grid gap-4 sm:grid-cols-3">
        {(
          [
            ["A", "top 20%"],
            ["B", "next 30%"],
            ["C", "the rest"],
          ] as const
        ).map(([grade, share]) => {
          const from = info.grade_bands[grade]?.min_score ?? 0;
          const upper =
            grade === "A"
              ? 100
              : grade === "B"
                ? (info.grade_bands.A?.min_score ?? 100) - 1
                : (info.grade_bands.B?.min_score ?? 1) - 1;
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
      <p className="mt-3 text-sm text-muted-fg">
        Cut-offs were set on validation data and stored in the model card. This page reads
        them; it does not know them.
      </p>

      <Band>What it uses, and what it is not allowed to</Band>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 border-0 p-0 text-sm font-semibold text-body">
            Features it uses ({info.features.length})
          </h3>
          <ul className="space-y-1 font-mono text-xs text-muted-fg">
            {info.features.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 border-0 p-0 text-sm font-semibold text-body">
            Excluded as leakage ({info.excluded_as_leakage.length})
          </h3>
          <ul className="space-y-1 font-mono text-xs text-muted-fg">
            {info.excluded_as_leakage.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-fg">
            The sales team fills these in after contacting a lead, so using them would mean
            predicting the past.
          </p>
        </div>
      </div>

      {/* 8. Last, and never collapsed behind an expander. */}
      <Band>What this model must not be used for</Band>
      <ul className="space-y-3 text-sm">
        {MUST_NOT.map((line) => (
          <li key={line} className="border-l-[3px] border-border pl-3">
            {line}
          </li>
        ))}
      </ul>

      {info.limits?.length ? (
        <>
          <Band>Limits, as the card records them</Band>
          <ul className="space-y-3 text-sm text-muted-fg">
            {info.limits.map((limit) => (
              <li key={limit} className="border-l-[3px] border-border pl-3">
                {limit}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
