import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const abs = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // Mirror the tsconfig `paths` aliases so tests can import via @components/*,
    // @src/*, … just like the app code (no relative imports).
    alias: {
      "@styles": abs("./styles"),
      "@app": abs("./src/app"),
      "@components": abs("./src/components"),
      "@auth": abs("./src/auth"),
      "@helpers": abs("./src/helpers"),
      "@lib": abs("./src/lib"),
      "@text": abs("./src/text"),
      "@i18n": abs("./src/i18n"),
      "@src": abs("./src"),
    },
  },
  test: {
    // No globals: every test imports `describe/it/expect` from "vitest", so `tsc` type-checks the
    // test files like the rest of the code (PFA-237).
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.{test,spec}.{ts,tsx,js,jsx}"],
          exclude: ["src/**/*.a11y.test.tsx"],
        },
      },
      {
        // axe checks on rendered components and screens (PFA-322): jsdom, providers, inert router.
        extends: true,
        test: {
          name: "a11y",
          environment: "jsdom",
          include: ["src/**/*.a11y.test.tsx"],
          setupFiles: ["./src/test/a11y/setup.ts"],
        },
      },
    ],
  },
});
