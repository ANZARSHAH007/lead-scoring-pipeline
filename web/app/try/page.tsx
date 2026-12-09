"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@phosphor-icons/react";

import {
  api,
  ApiError,
  ApiUnreachable,
  type Lead,
  type ModelInfo,
  type ScoreResult,
} from "@/lib/api";
import { labelFor } from "@/lib/labels";
import { Band, GradeChip, Problem, ReasonRow, ServiceDown } from "@/components/ui";

/* Field order follows how a rep learns about a lead, exactly as try-one-lead.md sets out:
   where it came from, what they did, who they are, preferences. Labels are in business
   language with units — "Time on website (seconds)", never `total_time_spent_on_website`.

   Every field is prefilled with the dataset's median or mode, so a first-time visitor can
   submit immediately and see something happen. Only admissible features appear: the form is
   itself a statement of the leakage rule. */
const ORIGINS = ["API", "Landing Page Submission", "Lead Add Form", "Lead Import"];
const SOURCES = [
  "Google",
  "Direct Traffic",
  "Olark Chat",
  "Organic Search",
  "Reference",
  "Welingak Website",
  "Select",
];
const OCCUPATIONS = [
  "Unemployed",
  "Working Professional",
  "Student",
  "Businessman",
  "Housewife",
  "Select",
];
const MOTIVATIONS = ["Better Career Prospects", "Flexibility & Convenience", "Select"];

const DEFAULTS: Lead = {
  prospect_id: "web-try-one",
  lead_origin: "Landing Page Submission",
  lead_source: "Google",
  total_visits: 3,
  total_time_spent_on_website: 900,
  page_views_per_visit: 2.5,
  specialization: "Finance Management",
  current_occupation: "Working Professional",
  what_matters_most: "Better Career Prospects",
  city: "Mumbai",
  country: "India",
  how_did_you_hear: "Online Search",
  do_not_email: false,
  do_not_call: false,
};

export default function TryOneLeadPage() {
  const [lead, setLead] = useState<Lead>(DEFAULTS);
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [info, setInfo] = useState<ModelInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [field, setField] = useState<string | undefined>();
  const [down, setDown] = useState<string | null>(null);
  const [bandsUnavailable, setBandsUnavailable] = useState(false);
  /** The score from the previous submit, so a resubmit can say which way it moved. */
  const [previous, setPrevious] = useState<number | null>(null);

  useEffect(() => {
    // The failure used to be swallowed with `.catch(() => undefined)`, which is how the page
    // ended up printing invented grade cut-offs of 80/50 when the real ones are 76/26 (D-039).
    api
      .modelInfo()
      .then(setInfo)
      .catch(() => setBandsUnavailable(true));
  }, []);

  function set<K extends keyof Lead>(key: K, value: Lead[K]) {
    setLead((current) => ({ ...current, [key]: value }));
  }

  /** `event` is optional so the retry on the service-down screen can resubmit the form the
   *  reader already filled in, rather than making them find the button again. */
  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setProblem(null);
    setField(undefined);
    setDown(null);
    try {
      const scored = await api.score(lead);
      setPrevious(result?.score ?? null);
      setResult(scored);
    } catch (error) {
      // Values are never cleared on failure — the page spec requires the form to survive.
      if (error instanceof ApiUnreachable) setDown(error.message);
      else if (error instanceof ApiError) {
        setProblem(error.detail);
        setField(error.field);
      } else setProblem(String(error));
    } finally {
      setBusy(false);
    }
  }

  // No `?? 80` / `?? 50` here. A number the model card did not report is a fabricated
  // measurement (CLAUDE.md rule 6), and the old fallbacks were wrong by 4 and 24 points
  // against the real 76 and 26 - they also contradicted the grade the API returned with the
  // score. When the cut-offs are unknown the meter is not drawn.
  const aFrom = info?.grade_bands?.A?.min_score;
  const bFrom = info?.grade_bands?.B?.min_score;
  const haveBands = typeof aFrom === "number" && typeof bFrom === "number";

  return (
    <div className="mx-auto max-w-[640px]">
      <h1 className="text-3xl font-semibold">Try one lead</h1>
      <p className="mt-2 text-muted-fg">
        Every field is one the model is allowed to see. Change one, submit again, and watch
        the score move — the cheapest way to see what it is reacting to.
      </p>

      {/* `noValidate` used to sit here, which switched off the browser's own `min={0}`
          enforcement - so a typed -5 submitted and relied entirely on the server (D-039).
          The page spec asks for both: client-side first, and the server's 422 message if it
          still arrives. */}
      <form onSubmit={submit}>
        {/* A disabled fieldset disables every control inside it. With only the button
            disabled, a field changed mid-flight produced a panel showing a score for values
            no longer on screen. */}
        <fieldset disabled={busy} className="contents">
        <Band>Where it came from</Band>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="How did the lead arrive?"
            value={lead.lead_origin ?? ""}
            options={ORIGINS}
            onChange={(value) => set("lead_origin", value)}
          />
          <Select
            label="Source"
            value={lead.lead_source ?? ""}
            options={SOURCES}
            onChange={(value) => set("lead_source", value)}
          />
        </div>

        <Band>What they did</Band>
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField
            label="Time on website (seconds)"
            hint="The strongest single signal in the data."
            value={lead.total_time_spent_on_website ?? 0}
            step={30}
            onChange={(value) => set("total_time_spent_on_website", value)}
          />
          <NumberField
            label="Visits"
            value={lead.total_visits ?? 0}
            onChange={(value) => set("total_visits", value)}
          />
          <NumberField
            label="Page views per visit"
            value={lead.page_views_per_visit ?? 0}
            step={0.5}
            onChange={(value) => set("page_views_per_visit", value)}
          />
        </div>

        <Band>Who they are</Band>
        <div className="grid gap-4 sm:grid-cols-2">
          <Text
            label="Specialisation"
            value={lead.specialization ?? ""}
            onChange={(value) => set("specialization", value)}
          />
          <Select
            label="Current occupation"
            value={lead.current_occupation ?? ""}
            options={OCCUPATIONS}
            onChange={(value) => set("current_occupation", value)}
          />
          <Select
            label="What matters most to them"
            value={lead.what_matters_most ?? ""}
            options={MOTIVATIONS}
            onChange={(value) => set("what_matters_most", value)}
          />
          <Text
            label="City"
            value={lead.city ?? ""}
            onChange={(value) => set("city", value)}
          />
          <Text
            label="Country"
            value={lead.country ?? ""}
            onChange={(value) => set("country", value)}
          />
          <Text
            label="How they heard about it"
            value={lead.how_did_you_hear ?? ""}
            onChange={(value) => set("how_did_you_hear", value)}
          />
        </div>

        <Band>Preferences</Band>
        <div className="flex flex-wrap gap-6">
          <Check
            label="Do not email"
            checked={Boolean(lead.do_not_email)}
            onChange={(value) => set("do_not_email", value)}
          />
          <Check
            label="Do not call"
            checked={Boolean(lead.do_not_call)}
            onChange={(value) => set("do_not_call", value)}
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-control bg-accent px-6 py-3 font-semibold text-on-accent transition-transform hover:-translate-y-px hover:shadow-md active:translate-y-0 disabled:opacity-70"
        >
          {busy ? (
            <Spinner size={18} weight="bold" aria-hidden="true" className="animate-spin" />
          ) : null}
          {busy ? "Scoring…" : "Score this lead"}
        </button>
        </fieldset>
      </form>

      {down && (
        <div className="mt-6">
          <ServiceDown detail={down} onRetry={() => void submit()} />
        </div>
      )}
      {problem && (
        <div className="mt-6">
          <Problem>
            {problem}
            {field ? (
              <span className="mt-1 block text-xs text-muted-fg">
                Check <span className="font-semibold">{labelFor(field)}</span>{" "}
                <code className="font-mono">{field}</code>. Everything else you entered has
                been kept.
              </span>
            ) : null}
          </Problem>
        </div>
      )}

      {result && (
        /* Kept mounted while a resubmit is in flight, dimmed rather than unmounted: the page
           spec's job for this screen is "change one field, resubmit, and watch the score
           move", and the panel used to vanish at exactly the moment there was something to
           watch. `aria-live` announces the new score, which was never announced at all. */
        <section
          aria-live="polite"
          aria-busy={busy}
          className={`animate-rise mt-8 rounded-card border border-border bg-card p-6 shadow-md transition-opacity ${
            busy ? "opacity-60" : ""
          }`}
        >
          <div className="flex items-baseline gap-3">
            <span className="tnum text-5xl leading-none font-semibold text-primary">
              {result.score}
            </span>
            <span className="text-muted-fg">/ 100</span>
            <GradeChip grade={result.grade} />
          </div>
          <p className="mt-2 text-sm text-muted-fg">
            about a {(result.probability * 100).toFixed(0)}% chance of converting
            {previous !== null && previous !== result.score ? (
              <span className="ml-2 font-semibold text-body">
                {result.score > previous ? "up" : "down"}{" "}
                {Math.abs(result.score - previous)} from {previous}
              </span>
            ) : null}
          </p>

          {/* Where this score sits between the cut-offs. A bare 62 does not tell a reader
              whether 62 is good; the cut-offs come from the model card, never from here. The
              scale used to read `C | B 26` and `B | A 76`, which is unreadable even to a
              technical visitor - it says it in words now (D-039). */}
          {haveBands ? (
            <div className="mt-5">
              <div className="relative h-2.5 rounded-full bg-muted">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, result.score))}%` }}
                />
                {[
                  ["b", bFrom],
                  ["a", aFrom],
                ].map(([key, cut]) => (
                  <div
                    key={key}
                    className="absolute -top-1 -bottom-1 w-0.5 bg-muted-fg"
                    style={{ left: `${cut}%` }}
                    aria-hidden="true"
                  />
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-fg">
                <span className="tnum font-semibold">{aFrom} and up</span> is grade A, call
                first · <span className="tnum font-semibold">{bFrom}–{aFrom - 1}</span> is
                grade B · <span className="tnum font-semibold">under {bFrom}</span> is grade C
              </p>
            </div>
          ) : bandsUnavailable ? (
            <p className="mt-5 text-xs text-muted-fg">
              Grade cut-offs are unavailable right now, so the scale is not shown. The grade
              beside the score came from the scoring service and is correct.
            </p>
          ) : null}

          <h2 className="mt-6 mb-2 font-mono text-xs tracking-[0.08em] uppercase text-muted-fg">
            Why
          </h2>
          <div className="space-y-1">
            {result.reasons.map((reason) => (
              <ReasonRow key={reason.feature} reason={reason} />
            ))}
          </div>

          <p className="mt-4 max-w-[60ch] text-xs text-muted-fg">
            These are the fields that pushed this particular score up or down the most. They
            describe what the model reacted to, not what causes a sale — a high score is not
            advice about what to change.
          </p>
          <p className="tnum mt-2 text-[11px] text-muted-fg">
            model {result.model_version}
          </p>
        </section>
      )}
    </div>
  );
}

/* --- fields. Labels are always visible: a placeholder is not a label (UI guidance §8). --- */

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-body">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted-fg">{hint}</span> : null}
    </label>
  );
}

const CONTROL =
  "w-full min-h-11 rounded-control border border-border bg-card px-3 py-2 text-base text-body transition-colors focus:border-primary focus:outline-none";

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <select className={CONTROL} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </Field>
  );
}

function Text({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label}>
      <input className={CONTROL} value={value} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

function NumberField({
  label,
  hint,
  value,
  step = 1,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        className={`${CONTROL} tnum`}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </Field>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-[var(--color-primary)]"
      />
      {label}
    </label>
  );
}
