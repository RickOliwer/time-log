---
name: check-ui
description: Use after any UI change in Timbank, before saying done. Checks the change in a real browser with playwright-cli, the way an admin or a customer would use it.
---

# Check the UI like a real person

## 1. Prepare
1. Run `bun run clean:checks` so only this task's results are left.
2. Check port 3000: `lsof -nP -iTCP:3000 -sTCP:LISTEN`. If something other
   than this app's dev server uses it, stop and ask.
3. If the dev server isn't running, start `vp dev --port 3000` in the
   background and note its PID.

## 2. Log in (only when auth exists, from PR 3)
- Run `bun run e2e:auth`. It logs in the seeded test users against the dev
  database and writes `.auth/admin.json` and `.auth/customer.json`.
- Load the right one with `playwright-cli state-load .auth/<role>.json`.
- Never type real passwords, and never use real customer accounts.

## 3. Use the page
1. Open the changed page the way the user gets there: start from `/` and
   click, don't jump straight to the URL.
2. Take a snapshot and read it. Check that:
   - all text is Swedish
   - amounts show "exkl. moms"
   - the exact time worked is drawn, never rounded (2 h 10 min off 10 h →
     "Kvar: 7 h 50 min av 10 h")
   - balances read correctly (e.g. "Kvar: 12 h 30 min av 30 h")
     and, for a monthly timbank, "Denna månad: 30 h av 30 h · Sparat från tidigare månader: 14 h"
3. Do the task the page is for, step by step: fill in the form, submit, edit,
   delete.
4. Try one bad input (empty field, 0 minutes, wrong format) and check for a
   clear Swedish error message.
5. Check the console and failed network requests. Any error is a finding.

## 4. Sizes and roles
- Admin pages: desktop (1280x720).
- Customer pages: desktop and mobile (390x844).
- Customer features (from PR 3): also log in as the customer and try what
  they must NOT be able to do: open `/admin`, and open another customer's
  data by changing an id in the URL. Both must be blocked.

## 5. Screenshots
- Only when something visual changed.
- Save as `.screenshots/<page>.png` and `.screenshots/<page>-mobile.png`.
  Overwrite; never add timestamps.
- Look at every screenshot you take before reporting it.

## 6. Finish
- New user flow? Add a Playwright test for it in `e2e/`.
- Close the browser. Stop the dev server if you started it.
- In the Proof section, list the pages checked, what you did on each, which
  sizes and roles, and any findings. Report findings you didn't fix; don't
  hide them.
