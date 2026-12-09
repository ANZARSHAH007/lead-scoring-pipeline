import { defineConfig } from "vitest/config";

/** `@/` must resolve the same way it does in Next, or a test import silently differs from
 *  what ships. Node environment only: these tests cover logic, not rendering.
 *
 *  `.mts`, not `.ts`, on purpose: as `vitest.config.ts` this file was ESM loaded as CommonJS,
 *  which Vite warns about on every run and which made the run itself flaky — two consecutive
 *  runs failed both test files with `Cannot read properties of undefined (reading 'config')`
 *  before passing again with no change to the config. The extension settles it (D-039). */
export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: { environment: "node", include: ["**/*.test.ts"] },
});
