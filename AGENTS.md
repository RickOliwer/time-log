# Timbank

Swedish web app for prepaid customer hours. See PLAN.md. Use bun and vp only.
The UI is in Swedish. Work is done in small PRs: never commit or push, and end
every task with a one-line commit message.

## Done means prove

- A task is only done when `bun run verify` passes (vp check + vp test run).
- Before handing over a PR, also run `bun run ready` (verify + e2e + build).
- End every task with a "Proof" section: the commands you ran and their output,
  and for UI changes what you checked in the browser. Couldn't check something?
  Write UNVERIFIED and why.
- Never weaken, skip or delete a test to make code pass.

## Use it like a real person

- After any UI change, check it in the browser with the check-ui skill before
  saying done.
- Every new user flow gets a Playwright test in e2e/.
- Customer-facing features need a test proving a customer can't see another
  customer's data or reach /admin.
- Only use localhost and the dev database. Never the production database or
  real customer accounts.


## Read before you work

Read only what's relevant to the task:

- TypeScript code: `docs/typescript-conventions.md`
- Tests: `docs/testing.md`
- Ledger code in src/server: `src/server/AGENTS.md`
