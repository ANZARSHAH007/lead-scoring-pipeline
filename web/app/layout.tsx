import type { Metadata } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";

import { Nav } from "@/components/Nav";
import "./globals.css";

/* Self-hosted by next/font: the files are served from this app, so there is no request to
   a font CDN on first paint and no layout shift while a webfont swaps in. The pairing is
   docs/08's — Fira Sans for prose, Fira Code for every number. */
const firaSans = Fira_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-fira-sans",
  display: "swap",
});

const firaCode = Fira_Code({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fira-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lead Scoring",
  description:
    "Scores a sales lead 0-100 the moment it arrives, with three plain-English reasons.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${firaSans.variable} ${firaCode.variable}`}>
      <body className="min-h-dvh">
        {/* A skip link, because the nav comes before the content in the DOM and a keyboard
            user should not have to tab through it on every page. */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary"
        >
          Skip to content
        </a>
        <div className="flex min-h-dvh flex-col lg:flex-row">
          <Nav />
          <main id="main" className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-8 lg:px-8">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
