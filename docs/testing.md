# Testing

- Run unit tests: `vp test run`. Run e2e tests: `bun run e2e`.
  Before saying done: `bun run verify`. Before handing over a PR: `bun run ready`.
- Never weaken, skip or delete a test, or change its expectation, to make
  code pass. Only change a test if the requested behavior changed or the
  test is provably wrong, and say why.

## What needs tests

- Ledger rules in src/server: always. See src/server/AGENTS.md for the edge
  cases.
- Access control: every protected page and server function needs a test
  that a customer is blocked from /admin and from other customers' data.
- Zod schemas: valid and invalid input.
- Bug fixes: when the bug is reproducible, write a failing test first, then
  fix it.
- Plain UI changes and refactors: run the existing tests; no new test needed
  unless the change adds a user flow.

## Unit tests (Vitest)

- Import from `vite-plus/test`, not `vitest`.
- Put `foo.test.ts` next to `foo.ts`.
- Test behavior through the public function, not internals.
- Mock the email boundary (SendGrid). Never send real email from tests.
- Never run tests against the production database.

## E2E tests (Playwright)

- One file per user flow in `e2e/`, named `<flow>.spec.ts`.
- Find elements the way a user does: `getByRole` with the Swedish text
  (`{ name: "Logga tid" }`). Avoid CSS selectors and test ids unless there's
  no other way.
- Fail the test on console errors and page errors, like e2e/home.spec.ts.
- Never use fixed waits (`waitForTimeout`). Wait for what the user would see.
- Logged-in tests (from PR 3) reuse `.auth/admin.json` and
  `.auth/customer.json` from `bun run e2e:auth`.
