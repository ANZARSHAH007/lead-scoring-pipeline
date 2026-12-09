"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DownloadSimple, UploadSimple } from "@phosphor-icons/react";

import { api, ApiError, ApiUnreachable, type Lead, type ModelInfo, type ScoreResult } from "@/lib/api";
import { readCsv, REQUIRED_COLUMNS, sampleCsv, type CsvCheck } from "@/lib/csv";
import { labelFor, METRIC_GLOSS } from "@/lib/labels";
import { Band, GradeChip, Problem, ServiceDown, Skeleton, StatTile } from "@/components/ui";
import { CaptureChart } from "@/components/CaptureChart";

const MAX_BATCH = 1000;

/** What each required column is, in words, for someone preparing a file by hand. */
const REQUIRED_HINT: Record<string, string> = {
  prospect_id: "anything that identifies the lead - an id, an email, a row number",
  lead_origin: "how they arrived: a form, the landing page, an import",
  total_time_spent_on_website: "seconds, as a whole number. The strongest single signal",
};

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

  /** Nothing is set synchronously here: both branches run after the request settles, so
   *  mounting this effect never queues a render of its own. */
  const loadInfo = useCallback(() => {
    api
      .modelInfo()
      .then((body) => {
        setInfo(body);
        setInfoDown(null);
      })
      .catch((error: unknown) =>
        setInfoDown(error instanceof Error ? error.message : String(error)),
      );
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  /** Score a parsed file. Split out from the input handler so retry can call it again
   *  with the leads already in state — the service being down must not cost the upload. */
  const scoreLeads = useCallback(async (leads: Lead[]) => {
    setProblem(null);
    setDown(null);
    setScoring(true);
    try {
      const body = await api.scoreBatch(leads);
      setResults(body.results);
    } catch (error) {
      if (error instanceof ApiUnreachable) setDown(error.message);
      // A 5xx is the service's fault, not the file's. Routing it to `Problem` told the
      // reader their CSV was wrong when nothing was wrong with it (D-039).
      else if (error instanceof ApiError && error.status >= 500) setDown(error.detail);
      else if (error instanceof ApiError)
        setProblem(error.field ? `${error.detail} (${error.field})` : error.detail);
      else setProblem(String(error));
    } finally {
      setScoring(false);
    }
  }, []);

  const onFile = useCallback(
    async (file: File) => {
      setProblem(null);
      setDown(null);
      setResults(null);
      const parsed = readCsv(await file.text(), MAX_BATCH);
      setCheck(parsed);
      if (!parsed.ok || !parsed.leads.length) return;
      await scoreLeads(parsed.leads);
    },
    [scoreLeads],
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

  const meanScore = useMemo(() => {
    if (!results?.length) return null;
    return results.reduce((sum, row) => sum + row.score, 0) / results.length;
  }, [results]);

  /** The headline metric applied to the file the reader just uploaded. This is the sentence
   *  that makes Capture@20% mean something: the share is the card's, the counts are theirs. */
  const captureSentence = useMemo(() => {
    const share = info?.metrics?.capture_at_20;
    if (typeof share !== "number" || !results?.length) return null;
    const toCall = Math.max(1, Math.round(results.length * 0.2));
    return `Calling the top ${toCall.toLocaleString()} of these ${results.length.toLocaleString()} leads should reach about ${(
      share * 100
    ).toFixed(0)}% of everyone in the file who will convert — that is what the ${(
      share * 100
    ).toFixed(1)}% below was measured to mean.`;
  }, [info, results]);

  function downloadSample() {
    download(sampleCsv(), "sample_leads.csv");
  }

  function downloadRanked() {
    const header = ["prospect_id", "score", "grade", "probability", "reason_1", "reason_2", "reason_3"];
    const lines = shown.map((row) =>
      [
        // Quoted like the reasons are: one comma in an id would otherwise shift every
        // column after it in the exported file.
        `"${row.prospect_id.replace(/"/g, '""')}"`,
        row.score,
        row.grade,
        row.probability.toFixed(4),
        ...row.reasons.slice(0, 3).map((reason) => `"${reason.text.replace(/"/g, '""')}"`),
      ].join(","),
    );
    download(
      [header.join(","), ...lines].join("\n") + "\n",
      onlyA ? "ranked_leads_grade_a.csv" : "ranked_leads.csv",
    );
  }

  return (
    <>
      <h1 className="text-3xl font-semibold">Rank leads</h1>
      <p className="mt-2 text-muted-fg">
        Upload a CSV of leads. They come back sorted best-first, with the three reasons behind
        each score.
      </p>

      {/* What the product is for, before any number. The sentence is the model card's own
          `headline.says`, written by the training run — not composed here, so the claim stays
          attributable to a logged measurement (D-039). */}
      {info?.headline ? (
        <p className="mt-4 max-w-[60ch] rounded-card border-l-[3px] border-primary bg-card px-4 py-3 text-base shadow-sm">
          Your reps can only call a fraction of new leads. This puts the ones most likely to
          buy at the top, so that{" "}
          <span className="font-semibold">{info.headline.says}</span>. Calling the same number
          of leads in random order would reach about 20%.
        </p>
      ) : null}

      {/* The landing state shows the model before asking for a file (D-036). */}
      {!results && (
        <>
          <Band>How well it does this, measured on leads it never saw</Band>
          {infoDown ? (
            <ServiceDown detail={infoDown} onRetry={loadInfo} />
          ) : info ? (
            <>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {/* Labelled in the reader's words, with the meaning under it. The technical
                    names and the other two metrics live on the model card, where a sceptic
                    is looking for them. */}
                <StatTile
                  label="of deals reached, calling only the top 20%"
                  value={
                    typeof info.metrics.capture_at_20 === "number"
                      ? `${(info.metrics.capture_at_20 * 100).toFixed(1)}%`
                      : "not measured"
                  }
                  hint="random order would reach 20%"
                />
                <StatTile
                  label="ranking quality"
                  value={
                    typeof info.metrics.roc_auc === "number"
                      ? info.metrics.roc_auc.toFixed(3)
                      : "not measured"
                  }
                  hint={METRIC_GLOSS.roc_auc}
                />
                <StatTile
                  label="grade A starts at"
                  value={info.grade_bands?.A?.min_score ?? "not set"}
                  hint="the best-scoring fifth of leads - call these first"
                />
                <StatTile
                  label="leads it was tested on"
                  value={
                    info.gain_curve?.length
                      ? info.gain_curve
                          .reduce((sum, point) => sum + point.leads, 0)
                          .toLocaleString()
                      : "not reported"
                  }
                  hint="held back during training, so these results are not practice"
                />
              </div>
              <div className="mt-6">
                <CaptureChart info={info} />
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} className="h-[104px]" />
              ))}
            </div>
          )}
        </>
      )}

      <Band>{results ? "Score another file" : "Score your own leads"}</Band>

      <div className="flex flex-wrap items-center gap-4">
        {/* `sr-only` clips an input but leaves it in the tab order, so this used to be an
            invisible, unnamed keyboard stop before the button that opens the same dialog.
            It is removed from the tab order and the button is the only stop (D-039). */}
        <input
          ref={fileInput}
          id="lead-csv"
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Reset first: without this, picking the same file again fires no change event,
            // so the obvious recovery after starting the service did nothing at all.
            event.target.value = "";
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

      {/* The required columns as a list, business label first, identifier second. The file
          genuinely needs these exact column names, so they stay — they just stop being the
          first thing a non-technical reader meets (D-039). */}
      <p className="mt-4 text-sm text-muted-fg">Your file needs three columns:</p>
      <ul className="mt-2 space-y-1 text-sm">
        {REQUIRED_COLUMNS.map((column) => (
          <li key={column} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold">{labelFor(column)}</span>
            <code className="font-mono text-xs text-muted-fg">{column}</code>
            {REQUIRED_HINT[column] ? (
              <span className="text-muted-fg">— {REQUIRED_HINT[column]}</span>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-3 max-w-[70ch] text-sm text-muted-fg">
        Everything else is optional — blanks and <code className="font-mono text-xs">Select</code>{" "}
        are treated as missing, exactly as they were in training. The sample file is made up,
        so no score from it means anything about a real lead.
      </p>

      {down && (
        <div className="mt-6">
          <ServiceDown
            detail={down}
            onRetry={check?.leads.length ? () => void scoreLeads(check.leads) : undefined}
          />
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
      {/* An empty or header-only file used to be a silent no-op: the reader picked a file and
          the page did not react at all. It is a valid file, not an error, so it is said
          plainly rather than shown in red (D-039). */}
      {check?.ok && check.leads.length === 0 && (
        <p className="mt-4 text-sm" aria-live="polite">
          That file has the right columns but no rows in it yet. Add your leads underneath the
          header row, or start from the sample above.
        </p>
      )}
      {check?.ok && check.message && (
        <p className="mt-4 text-sm text-muted-fg" aria-live="polite">{check.message}</p>
      )}
      {check?.ok && check.ignored.length > 0 && (
        <p className="mt-2 max-w-[70ch] text-sm text-muted-fg">
          Ignoring {check.ignored.length} column(s) the model does not use:{" "}
          <code className="font-mono text-xs">{check.ignored.join(", ")}</code>. Anything your
          team fills in <em>after</em> contacting a lead is left out on purpose — the model has
          to work at the moment the lead arrives. The model card explains why.
        </p>
      )}

      {/* Loading holds its own height so nothing below it jumps when results arrive. */}
      {scoring && (
        <div className="mt-8 space-y-4">
          <p className="text-sm text-muted-fg" aria-live="polite">
            Scoring {check?.leads.length.toLocaleString()} leads…
          </p>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-[104px]" />
            ))}
          </div>
          <Skeleton className="h-64" />
        </div>
      )}

      {results && !scoring && (
        /* The whole results region is announced, not just the loading message it replaces:
           the old `aria-live` sat on the skeleton, which unmounts the instant the results
           arrive, so completion was never read out at all (D-039). */
        <section aria-live="polite" aria-label="Results">
          <Band>Results</Band>
          {/* The four tiles `pages/rank-leads.md` names: scored, grade A, mean score,
              version. Grade B and C are in the table and do not need a tile each. */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile label="leads scored" value={results.length.toLocaleString()} />
            <StatTile
              label="grade A - call these first"
              value={counts.A.toLocaleString()}
              hint={
                results.length
                  ? `${((counts.A / results.length) * 100).toFixed(0)}% of the file`
                  : undefined
              }
            />
            <StatTile
              label="average score"
              value={meanScore === null ? "n/a" : meanScore.toFixed(1)}
              hint={`grade B from ${info?.grade_bands?.B?.min_score ?? "?"}, A from ${
                info?.grade_bands?.A?.min_score ?? "?"
              }`}
            />
            <StatTile
              label="scored by model"
              value={
                <span className="text-sm break-all">
                  {results[0]?.model_version ?? "unknown"}
                </span>
              }
            />
          </div>

          {captureSentence ? (
            <p className="mt-4 max-w-[70ch] rounded-card border-l-[3px] border-accent bg-card px-4 py-3 text-sm shadow-sm">
              {captureSentence}
            </p>
          ) : null}

          <div className="mt-6">
            <label className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyA}
                onChange={(event) => setOnlyA(event.target.checked)}
                className="size-4 accent-primary"
              />
              Show grade A only
            </label>
          </div>

          {/* Horizontal scroll inside the wrapper, never on the page — the page spec is
              explicit, and a table that widens the document breaks every other layout. The
              max-height is what makes the sticky header actually stick: without it the
              wrapper never becomes a vertical scrollport and the header leaves with the
              page (D-039). */}
          <div className="mt-4 max-h-[70vh] overflow-auto rounded-card border border-border bg-card shadow-sm">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Leads ranked by score, highest first. {shown.length} rows shown.
              </caption>
              <thead className="sticky top-0 z-10 bg-card">
                <tr className="border-b border-border text-left text-xs text-muted-fg">
                  <th scope="col" className="px-3 py-2 text-right">score</th>
                  <th scope="col" className="px-3 py-2">grade</th>
                  <th scope="col" className="px-3 py-2">lead id</th>
                  <th scope="col" className="px-3 py-2 text-right">chance of converting</th>
                  <th scope="col" className="px-3 py-2">why it scored this way</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row, index) => (
                  <tr
                    key={`${row.prospect_id}-${index}`}
                    className={`border-b border-border/60 transition-colors hover:bg-muted ${
                      index % 2 ? "bg-muted" : ""
                    }`}
                  >
                    <td className="tnum px-3 py-2 text-right font-semibold whitespace-nowrap">
                      {row.score}
                    </td>
                    <td className="px-3 py-2">
                      <GradeChip grade={row.grade} />
                    </td>
                    <td className="truncate px-3 py-2 font-mono text-xs">{row.prospect_id}</td>
                    {/* A share, in the words `/try` already uses. `0.761` under a header a
                        rep will not read was the least usable cell on the page. */}
                    <td className="tnum px-3 py-2 text-right whitespace-nowrap text-muted-fg">
                      {(row.probability * 100).toFixed(0)}%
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

          {/* Directly under the table, secondary, never floating — the page spec's words. */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted-fg">
              {shown.length.toLocaleString()} row(s) shown, highest score first. Scores use
              only what is known when a lead arrives — this is a ranking, not a decision about
              anyone.
            </p>
            <button
              type="button"
              onClick={downloadRanked}
              className="inline-flex min-h-11 items-center gap-2 rounded-control border-2 border-primary px-6 py-3 font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary"
            >
              <DownloadSimple size={18} weight="bold" aria-hidden="true" />
              {onlyA ? "Download grade A only" : "Download ranked CSV"}
            </button>
          </div>
        </section>
      )}
    </>
  );
}

function download(contents: string, filename: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  // Appended before the click and revoked on the next tick: Firefox and Safari have both
  // cancelled downloads whose anchor was detached or whose object URL was revoked in the
  // same tick as the click.
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
