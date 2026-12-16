import { defineConfig, lazyPlugins } from "vite-plus";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

const config = defineConfig({
  fmt: {
    ignorePatterns: ["src/routeTree.gen.ts", ".agents/**", ".claude/**", "PLAN.md"],
  },
  lint: {
    ignorePatterns: [".agents/**", ".claude/**", "src/routeTree.gen.ts"],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  resolve: { tsconfigPaths: true },
  // The app plugins (Nitro, TanStack Start) are not needed for unit tests.
  plugins: process.env.VITEST
    ? []
    : lazyPlugins(() => [nitro(), tailwindcss(), tanstackStart(), viteReact()]),
});

export default config;
