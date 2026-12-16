import { defineConfig, lazyPlugins } from "vite-plus";
import { configDefaults } from "vite-plus/test/config";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

// Libraries such as Base UI and TanStack Query ship 'use client' for React Server Components.
// TanStack Start has none, so the bundler can't use it and warns on every build. Only that one
// warning is hidden. Nitro builds the server with its own warning filter, so it is set there and
// keeps hiding what Nitro hides by default.
const NITRO_IGNORED_WARNINGS = new Set([
  "EVAL",
  "CIRCULAR_DEPENDENCY",
  "THIS_IS_UNDEFINED",
  "EMPTY_BUNDLE",
  "MODULE_LEVEL_DIRECTIVE",
]);

const config = defineConfig({
  fmt: {
    ignorePatterns: [
      "src/routeTree.gen.ts",
      ".agents/**",
      ".claude/**",
      "PLAN.md",
      "CLAUDE.md",
      "AGENTS.md",
    ],
  },
  lint: {
    ignorePatterns: [".agents/**", ".claude/**", "src/routeTree.gen.ts"],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  // Playwright specs live in e2e/ and run with `bun run e2e`, never in Vitest.
  test: { exclude: [...configDefaults.exclude, "e2e/**"] },
  resolve: { tsconfigPaths: true },
  // The app plugins (Nitro, TanStack Start) are not needed for unit tests.
  plugins: process.env.VITEST
    ? []
    : lazyPlugins(() => [
        nitro({
          rolldownConfig: {
            onwarn(warning, warn) {
              if (!NITRO_IGNORED_WARNINGS.has(warning.code ?? "")) warn(warning);
            },
          },
        }),
        tailwindcss(),
        tanstackStart(),
        viteReact(),
      ]),
});

export default config;
