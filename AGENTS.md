<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `bunx --no-install --package @tanstack/intent intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `bunx --no-install --package @tanstack/intent intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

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

## Never

- Never weaken, skip or delete a test, or change its expectation, to make code
  pass. See docs/testing.md.
- Never use a workaround to get around a rule, a test, a review step or an
  approval in this file.
- Never create Git commits or push. The repository owner does that.
- Never add `.env` files, credentials or secrets to Git. Never print secrets
  from `.env` files.

## Planning and handoff

- When asked to plan implementation work, first ask whether to continue on the
  current branch or create a new one from the latest `main`
  (e.g. `feat/profile-form`, `fix/checkout-validation`).
- For a feature or a bug fix, bump `version` in `package.json`.
- Bug fixes: when the bug is reproducible, write a regression test first and
  confirm it fails for the expected reason before fixing it.


## Read before you work

Read only what's relevant to the task:

- TypeScript code: `docs/typescript-conventions.md`
- Tests: `docs/testing.md`
- Ledger code in src/server: `src/server/AGENTS.md`
