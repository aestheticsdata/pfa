import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const abs = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // Mirror the tsconfig `paths` aliases: no relative imports, in tests either.
    alias: {
      "@core": abs("./src/core"),
      "@apps": abs("./src/apps"),
      "@cli": abs("./src/cli"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts"],
    // The year-long simulations (schedule, uploadBudget, ceilingTest) take 2–4 s on a laptop and
    // over 6 s on a busy CI runner: vitest's 5 s default failed them on every run there.
    testTimeout: 30_000,
  },
});
