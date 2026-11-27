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

  useEffect(() => {
    api.modelInfo().then(setInfo).catch(() => undefined);
  }, []);

  function set<K extends keyof Lead>(key: K, value: Lead[K]) {
    setLead((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    setField(undefined);
    setDown(null);
    try {
      setResult(await api.score(lead));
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

  const aFrom = info?.grade_bands?.A?.min_score ?? 80;
  const bFrom = info?.grade_bands?.B?.min_score ?? 50;

  return (
    <div className="mx-auto max-w-[640px]">
      <h1 className="text-3xl font-semibold">Try one lead</h1>
      <p className="mt-2 text-muted-fg">
        Every field is one the model is allowed to see. Change one, submit again, and watch
        the score move — the cheapest way to see what it is reacting to.
      </p>

      <form onSubmit={submit} noValidate>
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
      </form>

      {down && (
        <div className="mt-6">
          <ServiceDown detail={down} />
        </div>
      )}
      {problem && (
        <div className="mt-6">
          <Problem>
            {problem}
            {field ? (
              <span className="mt-1 block font-mono text-xs text-muted-fg">field: {field}</span>
            ) : null}
          </Problem>
        </div>
      )}

      {result && !busy && (
        <section className="animate-rise mt-8 rounded-card border border-border bg-card p-6 shadow-md">
          <div className="flex items-baseline gap-3">
            <span className="tnum text-5xl leading-none font-semibold text-primary">
              {result.score}
            </span>
            <span className="text-muted-fg">/ 100</span>
            <GradeChip grade={result.grade} />
          </div>
          <p className="mt-2 text-sm text-muted-fg">
            about a {(result.probability * 100).toFixed(0)}% chance of converting
          </p>

          {/* Where this score sits between the cut-offs. A bare 62 does not tell a reader
              whether 62 is good; the cut-offs come from the model card, never from here. */}
          <div className="mt-5">
            <div className="relative h-2.5 rounded-full bg-muted">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, result.score))}%` }}
              />
              {[bFrom, aFrom].map((cut) => (
                <div
                  key={cut}
                  className="absolute -top-1 -bottom-1 w-0.5 bg-muted-fg/60"
                  style={{ left: `${cut}%` }}
                  aria-hidden="true"
                />
              ))}
            </div>
            <div className="tnum mt-1 flex justify-between text-[11px] text-muted-fg">
              <span>0</span>
              <span>C | B {bFrom}</span>
              <span>B | A {aFrom}</span>
              <span>100</span>
            </div>
          </div>

          <h2 className="mt-6 mb-2 font-mono text-xs tracking-[0.08em] uppercase text-muted-fg">
            Why
          </h2>
          <div className="space-y-1">
            {result.reasons.map((reason) => (
              <ReasonRow key={reason.feature} reason={reason} />
            ))}
          </div>

          <p className="mt-4 text-xs text-muted-fg">
            Reasons are feature attributions, not causes. A high score is not advice about
            what to change.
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
