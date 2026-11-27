"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DownloadSimple, UploadSimple } from "@phosphor-icons/react";

import { api, ApiError, ApiUnreachable, type ModelInfo, type ScoreResult } from "@/lib/api";
import { readCsv, REQUIRED_COLUMNS, sampleCsv, type CsvCheck } from "@/lib/csv";
import { Band, GradeChip, Problem, ServiceDown, Skeleton, StatTile } from "@/components/ui";
import { CaptureChart } from "@/components/CaptureChart";

const MAX_BATCH = 1000;

export default function RankLeadsPage() {
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [infoDown, setInfoDown] = useState<string | null>(null);
  const [check, setCheck] = useState<CsvCheck | null>(null);
  const [results, setResults] = useState<ScoreResult[] | null>(null);
  const [scoring, setScoring] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [down, setDown] = useState<string | null>(null);
  const [onlyA, setOnlyA] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .modelInfo()
      .then(setInfo)
      .catch((error: unknown) =>
        setInfoDown(error instanceof Error ? error.message : String(error)),
      );
  }, []);

  const onFile = useCallback(
    async (file: File) => {
      setProblem(null);
      setDown(null);
      setResults(null);
      const parsed = readCsv(await file.text(), MAX_BATCH);
      setCheck(parsed);
      if (!parsed.ok || !parsed.leads.length) return;

      setScoring(true);
      try {
        const body = await api.scoreBatch(parsed.leads);
        setResults(body.results);
      } catch (error) {
        if (error instanceof ApiUnreachable) setDown(error.message);
        else if (error instanceof ApiError) setProblem(error.detail);
        else setProblem(String(error));
      } finally {
        setScoring(false);
      }
    },
    [],
  );

  const shown = useMemo(() => {
    if (!results) return [];
    const sorted = [...results].sort((a, b) => b.score - a.score);
    return onlyA ? sorted.filter((row) => row.grade === "A") : sorted;
  }, [results, onlyA]);

  const counts = useMemo(() => {
    const tally = { A: 0, B: 0, C: 0 } as Record<string, number>;
    for (const row of results ?? []) tally[row.grade] = (tally[row.grade] ?? 0) + 1;
    return tally;
  }, [results]);

  function downloadSample() {
    download(sampleCsv(), "sample_leads.csv");
  }

  function downloadRanked() {
    const header = ["prospect_id", "score", "grade", "probability", "reason_1", "reason_2", "reason_3"];
    const lines = shown.map((row) =>
      [
        row.prospect_id,
        row.score,
        row.grade,
        row.probability.toFixed(4),
        ...row.reasons.slice(0, 3).map((reason) => `"${reason.text.replace(/"/g, '""')}"`),
      ].join(","),
    );
    download([header.join(","), ...lines].join("\n") + "\n", "ranked_leads.csv");
  }

  return (
    <>
      <h1 className="text-3xl font-semibold">Rank leads</h1>
      <p className="mt-2 text-muted-fg">
        Upload a CSV of leads. They come back sorted by score, with the three reasons behind
        each one.
      </p>

      {/* The landing state shows the model before asking for a file (D-036). */}
      {!results && (
        <>
          <Band>Measured on held-out leads</Band>
          {infoDown ? (
            <ServiceDown detail={infoDown} />
          ) : info ? (
            <>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatTile
                  label="capture @ top 20%"
                  value={`${(info.metrics.capture_at_20 * 100).toFixed(1)}%`}
                />
                <StatTile label="ROC-AUC" value={info.metrics.roc_auc.toFixed(3)} />
                <StatTile
                  label="Brier — lower is better"
                  value={info.metrics.brier.toFixed(3)}
                />
                <StatTile label="grade A from" value={info.grade_bands.A.min_score} />
              </div>
              <div className="mt-6">
                <CaptureChart info={info} />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} className="h-[92px]" />
              ))}
            </div>
          )}
        </>
      )}

      <Band>{results ? "Score another file" : "Score your own leads"}</Band>

      <div className="flex flex-wrap items-center gap-4">
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void onFile(file);
          }}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="inline-flex min-h-11 items-center gap-2 rounded-control bg-accent px-6 py-3 font-semibold text-on-accent transition-transform hover:-translate-y-px hover:shadow-md active:translate-y-0"
        >
          <UploadSimple size={18} weight="bold" aria-hidden="true" />
          Upload a CSV
        </button>
        <button
          type="button"
          onClick={downloadSample}
          className="inline-flex min-h-11 items-center gap-2 rounded-control border-2 border-primary px-6 py-3 font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary"
        >
          <DownloadSimple size={18} weight="bold" aria-hidden="true" />
          Download a 25-row sample
        </button>
      </div>

      <p className="mt-3 text-sm text-muted-fg">
        Required columns:{" "}
        {REQUIRED_COLUMNS.map((column, index) => (
          <span key={column}>
            <code className="font-mono text-xs">{column}</code>
            {index < REQUIRED_COLUMNS.length - 1 ? ", " : ""}
          </span>
        ))}
        . Everything else is optional — blanks and <code className="font-mono text-xs">Select</code>{" "}
        are treated as missing, exactly as in training. The sample is synthetic, so no score
        from it means anything about a real lead.
      </p>

      {down && (
        <div className="mt-6">
          <ServiceDown detail={down} />
        </div>
      )}
      {check && !check.ok && (
        <div className="mt-6">
          <Problem>{check.message}</Problem>
        </div>
      )}
      {problem && (
        <div className="mt-6">
          <Problem>{problem}</Problem>
        </div>
      )}
      {check?.ok && check.message && (
        <p className="mt-4 text-sm text-muted-fg">{check.message}</p>
      )}
      {check?.ok && check.ignored.length > 0 && (
        <p className="mt-2 text-sm text-muted-fg">
          Ignoring {check.ignored.length} column(s) the model does not use:{" "}
          <code className="font-mono text-xs">{check.ignored.join(", ")}</code>. Columns the
          sales team fills in after contact are excluded on purpose — see the model card.
        </p>
      )}

      {/* Loading holds its own height so nothing below it jumps when results arrive. */}
      {scoring && (
        <div className="mt-8 space-y-4" aria-live="polite">
          <p className="text-sm text-muted-fg">
            Scoring {check?.leads.length.toLocaleString()} leads…
          </p>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-[92px]" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      )}

      {results && !scoring && (
        <>
          <Band>Results</Band>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile label="leads scored" value={results.length.toLocaleString()} />
            {(["A", "B", "C"] as const).map((grade) => (
              <StatTile
                key={grade}
                label={`grade ${grade}`}
                value={counts[grade].toLocaleString()}
                hint={
                  results.length
                    ? `${((counts[grade] / results.length) * 100).toFixed(0)}% of the file`
                    : undefined
                }
              />
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyA}
                onChange={(event) => setOnlyA(event.target.checked)}
                className="size-4 accent-[var(--color-primary)]"
              />
              Show grade A only
            </label>
            <button
              type="button"
              onClick={downloadRanked}
              className="inline-flex min-h-11 items-center gap-2 rounded-control border-2 border-primary px-6 py-3 font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary"
            >
              <DownloadSimple size={18} weight="bold" aria-hidden="true" />
              Download ranked CSV
            </button>
          </div>

          {/* Horizontal scroll inside the wrapper, never on the page — the page spec is
              explicit, and a table that widens the document breaks every other layout. */}
          <div className="mt-4 overflow-x-auto rounded-card border border-border bg-card shadow-sm">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Leads ranked by score, highest first. {shown.length} rows shown.
              </caption>
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-border text-left font-mono text-xs text-muted-fg">
                  <th scope="col" className="px-3 py-2 text-right">score</th>
                  <th scope="col" className="px-3 py-2">grade</th>
                  <th scope="col" className="px-3 py-2">prospect_id</th>
                  <th scope="col" className="px-3 py-2 text-right">probability</th>
                  <th scope="col" className="px-3 py-2">why</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row, index) => (
                  <tr
                    key={`${row.prospect_id}-${index}`}
                    className={`border-b border-border/60 transition-colors hover:bg-muted ${
                      index % 2 ? "bg-muted/40" : ""
                    }`}
                  >
                    <td className="tnum px-3 py-2 text-right font-semibold">{row.score}</td>
                    <td className="px-3 py-2">
                      <GradeChip grade={row.grade} />
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{row.prospect_id}</td>
                    <td className="tnum px-3 py-2 text-right text-muted-fg">
                      {row.probability.toFixed(3)}
                    </td>
                    <td
                      className="max-w-[26rem] truncate px-3 py-2 text-muted-fg"
                      title={row.reasons.map((reason) => reason.text).join(" · ")}
                    >
                      {row.reasons.map((reason) => reason.text).join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-muted-fg">
            {shown.length.toLocaleString()} row(s) shown, highest score first. Scores use only
            what is known when a lead arrives — a ranking, not a decision.
          </p>
        </>
      )}
    </>
  );
}

function download(contents: string, filename: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
