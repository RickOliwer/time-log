# Timbank: hour tracking for prepaid customer hours

## Context
Customers buy a "timbank": prepaid hours (e.g. 30 h) at a discount on the normal 1250 SEK/h ex moms. Right now, hours worked are written in a document. That document can be lost, and customers can't see how much they have left. We'll build a small hosted web app, in Swedish, that:
- stores the data safely
- lets you log work
- lets customers log in and see their balance and history
- tracks overtime for invoicing
- warns when a bank runs low

The work is split into **small PRs that you review one at a time**. This session only does **PR 1**: the project setup with a hello world page, plus this full plan saved as `PLAN.md` in the project root. After that you add skills and agent rules yourself before PR 2.

**Decisions made:**
- Stack: TanStack Start on Vercel.
- Customer login, with several contacts per company.
- The UI is in Swedish.
- ~~Every started hour is billed: 3 h 10 min counts as 4 h.~~ Changed: the exact time worked is drawn from the timbank (2 h 10 min takes 2 h 10 min), and overtime is billed by the minute, rounded to whole kronor. See "Exact minutes" below.
- Overtime is invoiced separately, so a new bank always starts full.

## Stack (all PRs)
- **Vite+** (`vp`) with bun: Oxlint + Oxfmt via `vp check`, Vitest via `vp test` (import from `vite-plus/test`)
- **TanStack Start / Router**, **TanStack Form** for every form, **TanStack Table** for every table, **TanStack Query** only where client fetching is needed
- **shadcn/ui on Base UI** (`@base-ui/react`, `components.json`), Tailwind 4
- Drizzle + Neon (`drizzle-orm/neon-http`), Better Auth (invite-only: magic link for customers, password for admins), SendGrid, zod, deployed to Vercel `fra1`
- The setup follows `/Users/rc/Desktop/code/work/capace-domains`, which already uses this stack: its `package.json`, `vite.config.ts`, `tsconfig.json`, `components.json` and `vercel.json` are the reference.

## PR plan

### PR 1: Setup + hello world (this session)
- Create `/Users/rc/Desktop/code/time-log` and run `git init` with `main`. I don't commit; you review and commit.
- Scaffold:
  - TanStack Start with Vite+ (`vp dev`, `vp build`, `vp check`, `vp test`), bun, TypeScript strict, `#/*` import alias, `vercel.json`
- Tailwind 4 + shadcn/ui (Base UI flavor) with `components.json`, and only the `button` component added.
- Install TanStack Form, Table and Query now and wire up the Query provider, so later PRs only add usage.
- `src/routes/index.tsx` shows a Swedish "Hej världen – Timbank" page using the shadcn `Button`.
- Add one trivial Vitest test (e.g. `src/lib/utils.test.ts` for `cn`) so `vp test run` proves the setup works.
- `.gitignore` (`.env*`, `node_modules`, build output) and `README.md` with the commands.
- **Save this full plan as `PLAN.md` in the project root.**
- No database, auth, CLAUDE.md or docs yet. You add the agent rules and skills.

### PR 2: Database + domain model + ledger rules
- Drizzle + Neon config, migrations, `.env.example`.
- Schema (`src/db/schema.ts`):
  - `customer`: name, orgNr?, hourlyRateSek default 1250, lowBalanceThresholdHours default 5, archivedAt?
  - `timebank`: customerId, hours, priceSek total ex moms, purchasedAt, note?
  - `time_entry`: customerId, workDate, minutesWorked, billedHours = ceil(min/60), description, createdBy
  - `overtime_invoice`: customerId, hours, rateSek snapshot, amountSek, invoiceRef?, invoicedThrough
  - `low_balance_alert`: customerId, timebankId, kind `low` | `empty`, sentAt
- Pure functions in `src/server/ledger.ts`, all unit-tested:
  - `billedHoursFor`: ceil to whole hours; ≤ 0 is rejected.
  - `allocate`: oldest bank first, only from banks bought on or before the work date. An entry can be split across banks. The rest is overtime, and a later bank never covers earlier overtime.
  - `balance`: remaining hours, overtime, and uninvoiced overtime in SEK.
  - `alertsToSend`: "low" when the threshold is crossed, "empty" at 0 or in overtime, each sent only once.
  - The lock rule: entries on or before the latest `invoicedThrough` can't be changed.

### PR 3: Auth
- Better Auth with an admin role and a `customer` role, plus `user.customerId`.
- Invite-only, DB rate limiting. Customers have no password: they enter their email and get a magic link (valid 15 min, single use). The email links to our own page, where a click signs in, so mail scanners can't use the link up. Only existing, unbanned customer contacts get a link, and the answer is the same for every address.
- Sessions: customers 6 hours, admins 7 days. Both are fixed from the moment of login (session refresh is off). Admins keep email + password (`/login?metod=losenord`, with reset by email).
- Routes: `/login`, `/glomt-losenord`, `/aterstall-losenord`.
- `create-admin` script.
- Seed script for the dev database only: one admin (with a test password from `.env.local`, gitignored) and one customer contact (no password; e2e reads the magic-link token from the dev database).
- `bun run e2e:auth`: logs in the seeded users and writes `.auth/admin.json` and `.auth/customer.json`, reused by playwright-cli and Playwright tests (referenced by `docs/testing.md` and the check-ui skill).
- Guards `requireAdmin()` and `requireCustomer()`. Customer guards always read `customerId` from the session, never from input.
- Tests: access-control tests.

### PR 4: Admin, customers and banks
- `/admin`: customer list in a TanStack Table showing remaining hours, a low/overtime badge and uninvoiced overtime.
- `/admin/kunder/ny` and customer editing (TanStack Form + zod).
- Adding, editing and deleting banks; a bank can only be deleted while unused.
- Done in PR 4: the customer table (hours left, status badge, uninvoiced overtime), create and edit customers, add/edit/delete timbanks. Statuses, in order of importance: error, overtime, empty, low, none, ok (`customer-summary.ts`). Rules are in `src/server/timebank-rules.ts`: a bank in an invoiced period is locked (no edit, no delete), a used bank can't be deleted, and an edit can never leave more overtime invoiced than worked. Not in PR 4: archiving customers (`archivedAt` exists, no screen yet).
- A bank can't be added or edited to a purchase date on or before the customer's latest `invoicedThrough`. Such a bank would cover overtime that is already invoiced, and the ledger would report more invoiced overtime than was worked (it throws on that). Use `isLocked` from `src/server/ledger.ts` for this check.

### PR 5: Time logging
- A "Logga tid" form with date, hours + minutes and a description, plus a live preview: "Debiteras: 4 h".
- The entry list as a TanStack Table, with edit and delete that respect the lock.
- Done in PR 5 (admin side): "Logga tid" and edit/delete on the customer page (`/admin/kunder/<id>/tid/...`), with the live "Debiteras: 4 h" preview using the ledger's own `billedHoursFor`. Billed hours are never taken from the form. Rules are in `src/server/time-entry-rules.ts`: work on or before the latest `invoicedThrough` can't be added, changed, moved into or out of that period, or deleted, and no change may leave more overtime invoiced than worked. Entries show an overtime badge when no timbank covered them. Low-balance emails are PR 7, and the customer's own view of the work log is PR 6. Not in PR 5: pagination of long work lists.

### PR 6: Customer contacts + customer portal
- Invite and remove contacts. Adding a contact needs no password: they just ask for a magic link on `/login`. Emails are sent by SendGrid; locally the email is only logged.
- `/` for customers:
  - "Kvar: 12 h av 30 h" with a progress bar
  - banks and work log as TanStack Tables
  - an overtime notice
  - "exkl. moms" next to amounts
- Tests: a customer can only see their own data and can't reach `/admin`.
- Done in PR 6: contacts are added and removed on the admin customer page (`Kontaktpersoner`, `/admin/kunder/<id>/kontakter/ny`). Adding one creates a customer login with no password and emails them (logged locally, SendGrid in production) a pointer to the login page; the email holds no login link. Removing one deletes the login, so their session ends at once. The portal lives at `/portal`, where customers land after signing in (not at `/`). `src/server/portal-view.ts` copies exactly the fields a customer may see, and `getPortal` takes no input: the company comes from the session. Customers don't see the hourly rate, the low-balance threshold, admin notes, the organisation number or lock state.
- Also fixed in PR 6: the password rule on `/admin/create-user` demanded a password for everyone, so no customer contact could be created through the app. A customer may now be created without one, and only when the role is named `customer`.

### PR 7: Overtime invoicing + low-balance alerts
- "Markera som fakturerad": creates an `overtime_invoice` row and locks the entries it covers.
- CSV export: date, description, billed hours, rate, amount ex moms.
- After an entry is logged or edited, `alertsToSend` runs. Alerts are emailed to you and the contacts via `waitUntil`.
- The email boundary is mocked in tests.
- Done in PR 7: on the customer page, "Fakturerad övertid" lists the invoices and "Fakturera övertid" (`/admin/kunder/<id>/fakturor/ny`) previews what invoicing through a date covers (the date is in the address, default today) and records it, with an optional invoice number. The rules are pure, in `src/server/invoicing.ts`: a date in the future, a date not after the latest invoice, no overtime to invoice, and data that doesn't add up are all refused. The invoice stores the rate it was made at. Each invoice has a CSV (`/api/fakturor/<customer>/<invoice>/csv`, admins only, `;`-separated with a byte order mark so å, ä and ö open in Excel; a description that starts like a formula gets an apostrophe).
- Alerts (`src/server/alerts.ts`): after work is logged or edited, `alertsToSend` decides, a row in `low_balance_alert` is written first (unique per timbank and kind), and only a newly written kind is emailed: to every admin (link to the customer). Customers are never emailed by default: only when the customer has asked for it and the admin turns on "Skicka saldovarningar till kundens kontakter" in Kunduppgifter (`customer.alert_contacts`, off by default and for every existing customer) do the contacts get it too (link to `/portal`). Production needs the migration `20261216142311_customer_alert_contacts` (`bun run prod:migrate`) before or with this deploy. The emails are sent in the background; a failed email is logged and not retried, and never undoes the work. Deleting work and changing timbanks send nothing.

### PR 8: Deploy
- Vercel project, the Neon integration with a `dev` branch, env vars (`DATABASE_URL`, `BETTER_AUTH_SECRET`/`URL`, `SENDGRID_API_KEY`, sender), and `db:migrate` against prod.
- I write the steps; you deploy.
- Done in PR 8: Vercel's build command is `scripts/vercel-build.ts`. A production build checks the environment (`scripts/deploy-plan.ts`, unit-tested: database addresses, auth secret and https address, SendGrid key, and no test-account variables), builds, then applies the migrations. Previews and local builds only build. The deploy checklist, the env var table, how to write migrations that are safe to deploy, and rolling back are in `docs/deploy.md`.

### Exact minutes (after PR 8)
- The ledger counts minutes: a timbank of 10 h holds 600 minutes, and work draws exactly its `minutesWorked`. Overtime is invoiced by the minute: `overtimeAmountSek` = minutes × rate / 60, rounded to whole kronor (half up), which the database checks on every invoice. Timbanks are still bought, and the low-balance threshold still set, in whole hours.
- The "Debiteras" preview is gone (it would only repeat what was typed). Admin and portal show time as `2 h 10 min`; customers now see the exact time worked, since that is what they pay for. The low-balance emails say e.g. "4 timmar och 30 minuter". The invoice CSV has the overtime as text and in whole minutes, and its row amounts always add up to the total.
- Migration `exact_minutes` (safe with the old code still running, see `docs/deploy.md`): `time_entry.billed_hours` becomes nullable and loses its check, `overtime_invoice` gets `minutes` (filled in from `hours` for existing rows) and its `hours` becomes nullable.
- **Follow-up PR (next deploy):** drop `time_entry.billed_hours` and `overtime_invoice.hours`, make `overtime_invoice.minutes` required, and remove `invoiceMinutes`' fallback in `src/server/customers.ts` and the `overtime_invoice_has_time` check.

### Fakturaunderlag (invoice basis)
- Each recorded overtime invoice has a page, `/admin/kunder/<id>/fakturor/<invoice>` ("Underlag" on the invoice row), showing what the invoicing needs: company, organisation number, the overtime outside the bought timbank line by line (date, description, time), the rate and the amount ex moms. "Skicka till …" emails it, after a confirm, to `INVOICE_EMAIL` (production default `faktura@capace.se`; outside production a `.test` address that is never sent), with the CSV attached. It is sent while the admin waits, so a failure shows; `overtime_invoice.basis_sent_at` is only written once SendGrid took it, and the row shows "Skickat <datum>". Sending again asks first. A customer without an organisation number can't be sent yet.
- The invoice number can be added, changed or cleared afterwards on the same page, for when the invoice is made from the basis. The CSV download stays.
- The email text is pure (`src/server/invoice-basis.ts`), so the page and the email say the same. Migration `invoice_basis_sent` adds a nullable column, safe in one deploy.

### Månadstimbank (monthly timbank)
- A customer can have a monthly timbank: so many hours a month, for a price, from a month on (`customer.monthly_hours`, `monthly_price_sek`, `monthly_from_month`; all three or none). Each month gets a timbank of its own, dated the 1st, with `timebank.month` set. The database allows one per customer and month (`timebank_one_per_month`).
- No scheduled job: the due months are made when a customer is loaded (`loadLedger`, the customer list, so the admin pages, the portal and logging time), with `onConflictDoNothing`. A month whose 1st is in an invoiced period is skipped, and the start month can't be set there.
- Hours not used carry over by themselves: the ledger spends the oldest timbank first. Running out mid-month is still overtime, at the customer's hourly rate; the next month's hours never cover it.
- The form suggests the price from the offer: from 30 h a month 20 % off the hourly rate (30 h × 1 250 kr → 30 000 kr), below that the ordinary rate (20 h → 25 000 kr). The admin can change it.
- Changing it applies to the months without a timbank yet. Stopping it keeps the timbanks made. While it is on, a month's timbank can be edited but not deleted (it would come back).
- Admin and portal show "Kvar: 44 h" with "Denna månad: 30 h av 30 h · Sparat från tidigare månader: 14 h"; the portal bar follows this month. Customers don't see the terms, only their timbanks.
- Not in scope yet: the year-end reconciliation. Migration `monthly_timebank` only adds nullable columns and constraints, safe in one deploy.

### Orgs (several companies), in five PRs
Other businesses can use Timbank: each is an org, and sees only its own customers. Decided: only
the platform owner creates orgs (no public sign-up); an admin belongs to one org; inside it the
owner manages people and settings and an admin does the timbank work; per-org settings get their
own PR. The PRs: 1 foundation, 2 scoping every admin query by org, 3 the owner invites and removes
admins, 4 the platform owner creates orgs, 5 per-org settings and `customer.organization_id`
required.

**PR 1, foundation (nothing visible changes):**
- Better Auth's organization plugin: tables `organization`, `member`, `invitation`. A person is in
  at most one org (`member_user_unique`, added by `scripts/generate-auth-schema.ts`, since Better
  Auth has no option for it). Org roles are `owner` and `admin`.
- The admin and organization plugins' endpoints are refused (403) to every browser
  (`isServerOnlyAuthPath`): the admin plugin reaches every org's users, and the organization
  plugin's rules are not ours. Our server code calls them through `auth.api`, without a session.
  Until now an admin could use the admin API; no page did.
- `requireAdmin()` reads the admin's membership on every call and returns their org; an admin
  without one is refused. `requireOwner()` and `requirePlatformOwnerSession()` are ready for PRs 3
  and 4. `user.platform_owner` marks the platform owner; only `create-admin --platform-owner` sets it.
- Migration `orgs`: new tables and nullable columns, safe in one deploy. It turns the business of
  before into the org "Capace" (the oldest admin its owner, the other admins admins, every
  customer in it); `src/db/orgs-backfill.test.ts` runs it on such data. New customers get the org
  of the admin who adds them. One made by the old code during the deploy has none; PR 5 fills
  those in before the column becomes required.
- `create-admin` takes `--org <slug>`, `--owner` and `--platform-owner`, and asks for the org when
  it is left out. Making an existing account the platform owner comes with PR 4.
- Nothing is scoped by org yet: with "Capace" the only real org that changes nothing. PR 2 must
  ship before a second real org exists.

**PR 2, each org sees only its own data:**
- Every admin server function about a customer starts with `requireAdminOf(customerId)`: the
  admin's org must be the customer's. Another org's customer, one in no org and one that does not
  exist are all the same "not found", so they can't be told apart. The CSV download checks the same
  and answers 404.
- The customer list reads only the org's customers, and only their timbanks, work and invoices.
- Low-balance emails go to the admins of the customer's own org (`orgAlertRecipients`), no longer
  to every admin. A customer in no org mails no admin.
- Writes to a timbank or a piece of work also name the customer in their `where`, besides the rule
  that found them among the customer's own.
- The org queries take the database as an argument (`src/server/org-queries.ts`) and are tested on
  a real Postgres. `e2e/org-isolation.spec.ts` tries every page, the CSV and all 19 server
  functions on another org's customer, each next to the same call on the admin's own, and checks
  that nothing of the other customer changed.

**PR 3, the owner invites and removes admins:**
- `/admin/administratorer` ("Administratörer" in the header): the org's owner and admins and its
  unanswered invitations. Every admin sees it; only the owner invites, sends again, withdraws,
  changes roles and removes (`requireOwner()`, and no buttons for the others).
- An invitation is a row in the organization plugin's `invitation` table, written by us
  (`org-admins.ts`), and our own email with a link to `/inbjudan?id=…`. It works for 7 days and
  once. Inviting the same address again withdraws the earlier link. An address that already has an
  account (a customer contact, or an admin anywhere) can't be invited: one account is one person in
  one place.
- `/inbjudan` needs no account: the person chooses a name and a password (the usual rules), gets an
  admin account with the invitation's address and the invited role, and is signed in on the server
  (no sign-in request, so no rate limit). The invitation is claimed in one conditional update
  before the account is made, so one link can't make two accounts.
- Rules (`org-rules.ts`): an owner can't remove themselves or change their own role, and an org
  always keeps an owner. A removed admin is signed out at once and banned: an admin without an org
  has nothing to do, and their name stays on the work they logged. Inviting that address again is
  not possible yet.
- Every owner action is scoped to the owner's org; `e2e/org-invites.spec.ts` checks that another
  org's people and invitations can't be seen or changed, and that a plain admin is refused even
  when calling the server functions directly.

## Verification (PR 1)
1. Run `vp install`, `vp check` (Oxlint + Oxfmt + types) and `vp test run`; all must pass.
2. Check port 3000 with `lsof -nP -iTCP:3000 -sTCP:LISTEN`. If it's taken, ask you before starting anything.
3. Start `vp dev` in the background and note the PID/task id. Load `http://localhost:3000` and confirm the hello world page and the shadcn button render.
4. Run `vp build`, which must succeed.
5. Stop the dev server by its PID and confirm port 3000 is free.
6. Give you a commit message, e.g. `chore: scaffold TanStack Start app with shadcn/base-ui, Vite+ and hello world page`.
7. After plan mode, save a memory: you want small, reviewable PRs instead of one big implementation.
