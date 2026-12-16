import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: real browser against the dev server. Run with `bun run e2e`.
 *
 * Logged-in tests reuse the sessions that the "auth-setup" project saves in `.auth/`. It runs
 * first, and only signs in again when a saved session has expired. `bun run e2e:auth` forces it.
 * It needs the test users in the dev database: `bun run db:seed:test`.
 */
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "auth-setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /auth\.setup\.ts/,
      dependencies: ["auth-setup"],
    },
  ],
  webServer: {
    command: "vp dev --port 3000",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
