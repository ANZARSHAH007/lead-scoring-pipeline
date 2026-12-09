"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChartBar, FileText, UserFocus } from "@phosphor-icons/react";

import { api, type Health } from "@/lib/api";

/* Three pages, each named in words with the icon as decoration (docs/08: nothing is
   conveyed by a glyph alone). Real links, so the browser back button works and every page
   is deep-linkable — two things the Streamlit radio could never give us. */
const PAGES = [
  { href: "/rank", label: "Rank leads", Icon: ChartBar },
  { href: "/try", label: "Try one lead", Icon: UserFocus },
  { href: "/model", label: "Model card", Icon: FileText },
] as const;

/** Is the API up, and which model is it serving? Polled once a minute: the version is the
 *  one fact that makes a screenshot of this app attributable to a training run. */
function useHealth() {
  const [health, setHealth] = useState<Health | null>(null);
  const [down, setDown] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const result = await api.health();
        if (active) {
          setHealth(result);
          setDown(false);
        }
      } catch {
        if (active) setDown(true);
      }
    };
    check();
    const timer = setInterval(check, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return { health, down };
}

export function Nav() {
  const pathname = usePathname();
  const { health, down } = useHealth();

  return (
    <nav
      aria-label="Pages"
      className="shrink-0 border-b border-border bg-card lg:min-h-dvh lg:w-64 lg:border-r lg:border-b-0"
    >
      <div className="flex flex-col gap-6 p-4 lg:p-6">
        <div>
          <p className="font-mono text-base font-semibold text-foreground">Lead Scoring</p>
          <p className="mt-1 text-xs text-muted-fg">
            Scores a lead the moment it arrives
          </p>
        </div>

        <ul className="flex gap-1 lg:flex-col">
          {PAGES.map(({ href, label, Icon }) => {
            const active = pathname === href || (href === "/rank" && pathname === "/");
            return (
              <li key={href} className="flex-1 lg:flex-none">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-2 rounded-control px-3 py-2 text-sm transition-colors ${
                    active
                      ? "bg-primary text-on-primary"
                      : "text-body hover:bg-muted"
                  }`}
                >
                  <Icon size={18} weight={active ? "fill" : "regular"} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Status. Not decoration: if this says the service is down, every number on every
            page is stale, and the user should know that before reading one. */}
        <div
          className={`rounded-control border px-3 py-2 text-xs ${
            down
              ? "border-destructive/30 text-destructive"
              : "border-border text-muted-fg"
          }`}
        >
          {/* "API up" / "API unreachable" is developer vocabulary, and it sat in the
              persistent chrome of all three pages. The reader-facing name for the thing is
              the scoring service, which the error screen already calls it (D-039). */}
          {down ? (
            <span>Scoring service not responding</span>
          ) : health ? (
            <>
              <span className="block">Scoring service ready</span>
              <span className="tnum mt-0.5 block text-xs break-all">
                {health.model_version}
              </span>
            </>
          ) : (
            <span>Checking…</span>
          )}
        </div>

        <p className="hidden max-w-[22ch] text-xs leading-relaxed text-muted-fg lg:block">
          Uses 13 details known the moment a lead arrives. Anything your team fills in after
          contacting them is deliberately left out.
        </p>
      </div>
    </nav>
  );
}
