import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

/** `@/` must resolve the same way it does in Next, or a test import silently differs from
 *  what ships. Node environment only: these tests cover logic, not rendering. */
export default defineConfig({
  resolve: { alias: { "@": resolve(__dirname, ".") } },
  test: { environment: "node", include: ["**/*.test.ts"] },
});
