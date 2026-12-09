"use client";

/**
 * The error boundary (D-039).
 *
 * Without this file, any render-time throw in a page produces Next's bare production
 * fallback - "Application error: a client-side exception has occurred" - which is precisely
 * the raw-exception outcome CLAUDE.md rule 4 forbids. The audit found a reachable path to it:
 * a contract change that made a metric absent would have dereferenced `undefined.toFixed`
 * and whited out the page.
 *
 * It says what happened in plain words, offers the one action that usually works, and shows
 * the technical message only where it is useful. Nothing here blames the reader.
 */

import { useEffect } from "react";
import { ArrowClockwise, WarningCircle } from "@phosphor-icons/react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // The browser console is where a developer looks; the screen is for the reader.
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="rounded-card border border-destructive/30 bg-card p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <WarningCircle
          size={22}
          weight="bold"
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-destructive"
        />
        <div className="space-y-3">
          <p className="font-semibold text-foreground">This page could not be displayed.</p>
          <p className="text-sm text-muted-fg">
            Nothing was sent anywhere and nothing was changed. Reloading usually fixes it. If
            it keeps happening, the scoring service and this page are probably out of step with
            each other.
          </p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center gap-2 rounded-control border-2 border-primary px-6 py-3 font-semibold text-primary transition-colors hover:bg-primary hover:text-on-primary"
          >
            <ArrowClockwise size={18} weight="bold" aria-hidden="true" />
            Try again
          </button>
          {process.env.NODE_ENV === "development" && (
            <pre className="overflow-x-auto rounded-control bg-muted px-3 py-2 font-mono text-xs text-body">
              {error.message}
              {error.digest ? `\ndigest: ${error.digest}` : ""}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
