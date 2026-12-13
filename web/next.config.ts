import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

  /**
   * `/` goes to `/rank`, which is the default page per `pages/rank-leads.md`.
   *
   * This lives here rather than in `app/page.tsx` because of how the two options behave
   * under `cacheComponents`. A `redirect()` inside a page component works by *throwing*
   * (`NEXT_REDIRECT`), and with `partialPrefetching` on, Next prerenders each route's
   * instant shell - so every prefetch of `/` aborted that prerender and logged
   * "Could not validate `instant` because an error prevented the target segment from
   * rendering" with the redirect as its cause. The redirect worked; the noise was a real
   * prerender failing on a route that has nothing to prerender.
   *
   * A config redirect is matched before the filesystem route, so nothing renders at all.
   * `permanent: false` keeps the 307 the app already sent - a 301 would be cached by the
   * browser forever and is the wrong answer if the default page ever changes.
   */
  async redirects() {
    return [{ source: "/", destination: "/rank", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
