/**
 * The shared pieces every page is built from (task T-606).
 *
 * Each one encodes a rule from docs/08 or the page specs in
 * `design-system/lead-scoring-pipeline/pages/`, so that following the design system is the
 * path of least resistance rather than a thing to remember.
 */

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, WarningCircle } from "@phosphor-icons/react/dist/ssr";

import type { Reason } from "@/lib/api";

/* -------------------------------------------------------------------------- */

const GRADE_CLASS: Record<string, string> = {
  A: "bg-grade-a text-grade-a-fg",
  B: "bg-grade-b text-grade-b-fg",
  C: "bg-grade-c text-grade-c-fg",
};

/**
 * A grade chip. **Always carries its letter** — the colour is a second encoding, never the
 * only one (WCAG 1.4.1, and docs/08 says so in as many words).
 */
export function GradeChip({ grade }: { grade: string }) {
  return (
    <span
      className={`inline-flex min-w-7 items-center justify-center rounded-full px-2.5 py-0.5 text-sm font-semibold ${
        GRADE_CLASS[grade] ?? GRADE_CLASS.C
      }`}
    >
      {grade}
    </span>
  );
}

/**
 * One summary tile. The page specs are explicit about what these are not: "these orient,
 * they are not the content" — so no icons, no sparklines, no coloured backgrounds, and no
 * animated counters.
 */
export function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="animate-rise flex h-full flex-col justify-center gap-1 rounded-card border border-border bg-card px-6 py-4 shadow-sm">
      <div className="tnum text-2xl leading-none font-semibold text-primary">{value}</div>
      <div className="text-xs tracking-wide text-muted-fg">{label}</div>
      {hint ? <div className="text-xs text-muted-fg/80">{hint}</div> : null}
    </div>
  );
}

/** A band label. A real `h2`, not a styled div: the page keeps a heading outline a screen
 *  reader can navigate, which is a mistake this project has already made twice (D-037). */
export function Band({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-8 mb-3 border-b border-border pb-2 font-mono text-xs tracking-[0.08em] uppercase text-muted-fg">
      {children}
    </h2>
  );
}

/** One reason. Direction is carried by the arrow **and** the edge colour — never colour
 *  alone, which the page specs call out explicitly. */
export function ReasonRow({ reason }: { reason: Reason }) {
  const up = reason.direction === "up";
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <div
      className={`animate-rise flex items-start gap-2 border-l-[3px] py-1.5 pl-3 ${
        up ? "border-primary" : "border-accent"
      }`}
    >
      <Icon
        size={16}
        weight="bold"
        aria-hidden="true"
        className={`mt-0.5 shrink-0 ${up ? "text-primary" : "text-accent"}`}
      />
      <span className="flex-1">
        {reason.text} <span className="font-mono text-xs text-muted-fg">{reason.feature}</span>
      </span>
      {/* The arrow is decorative; the direction is also stated in words for a screen reader. */}
      <span className="sr-only">{up ? "increases the score" : "decreases the score"}</span>
    </div>
  );
}

/**
 * The one screen for "the scoring service is not responding", shared by every page because
 * the page specs ask for exactly that. It names the command that fixes it, since in
 * development the usual cause is that the API simply is not running.
 */
export function ServiceDown({ detail }: { detail?: string }) {
  return (
    <div
      role="alert"
      className="rounded-card border border-destructive/30 bg-card p-6 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <WarningCircle size={22} weight="bold" aria-hidden="true" className="mt-0.5 text-destructive" />
        <div className="space-y-3">
          <p className="font-semibold text-foreground">
            The scoring service is not responding.
          </p>
          <p className="text-sm text-muted-fg">
            Nothing was lost — whatever you typed or uploaded is still here. Start the API
            with:
          </p>
          <pre className="overflow-x-auto rounded-control bg-muted px-3 py-2 font-mono text-xs text-body">
            .venv\Scripts\python -m uvicorn leadscore.api.main:app --port 8000
          </pre>
          {detail ? <p className="font-mono text-xs text-muted-fg">{detail}</p> : null}
        </div>
      </div>
    </div>
  );
}

/** An inline problem with what the user supplied — distinct from the service being down. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-control border border-destructive/30 bg-card px-4 py-3 text-sm"
    >
      <WarningCircle size={18} weight="bold" aria-hidden="true" className="mt-0.5 shrink-0 text-destructive" />
      <div>{children}</div>
    </div>
  );
}

/** Height is held while loading so the layout does not jump when content arrives — the
 *  page specs ask for this by name, and it is what keeps cumulative layout shift near 0. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-card bg-muted ${className}`} aria-hidden="true" />;
}
