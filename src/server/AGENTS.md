# Ledger rules (src/server)

These functions decide what customers pay. Treat every change as money.

- Keep `ledger.ts` pure: no database, no dates from the clock, no I/O.
  Callers pass everything in.
- The rules, as in PLAN.md:
  - Time is exact minutes: work draws its `minutesWorked` from the banks,
    with no rounding. Banks are bought in whole hours (× 60). ≤ 0 minutes is
    rejected.
  - `allocate`: oldest bank first, only from banks bought on or before the
    work date. An entry can be split across banks. The rest is overtime, and
    a later bank never covers earlier overtime.
  - `balance`: remaining minutes, overtime minutes, and uninvoiced overtime in
    SEK (ex moms).
  - `overtimeAmountSek`: minutes × hourly rate / 60, rounded to whole SEK,
    half up. The database checks invoices with the same sum.
  - `alertsToSend`: "low" when the threshold is crossed, "empty" at 0 or in
    overtime, each sent only once.
  - The lock: entries on or before the latest `invoicedThrough` can't be
    changed.
- The monthly timbank (`monthly-timebank.ts`, pure too) makes ordinary
  timbanks, one per month dated the 1st; the ledger rules above are unchanged.
  Its price suggestion: from 30 h a month 20 % off the hourly rate, rounded
  half up to whole SEK.
- Orgs: `requireAdmin()` returns the admin's `organizationId`. From the
  scoping PR on, every admin query takes it, and a customer of another org
  reads as not found.
- Every change needs unit tests for the edge cases: exactly on the hour,
  1 minute over, rounding of the overtime price, 0 and negative minutes,
  an entry split across two banks, work dated before a bank was bought, overtime, a later bank after overtime,
  the threshold crossed exactly, and the locked period.
- The tests are the spec. If a rule changes, change the test first and say why.
