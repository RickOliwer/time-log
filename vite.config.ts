import { defineConfig, lazyPlugins } from "vite-plus";
import { configDefaults } from "vite-plus/test/config";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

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
    : lazyPlugins(() => [nitro(), tailwindcss(), tanstackStart(), viteReact()]),
});

export default config;
