# Ledger rules (src/server)

These functions decide what customers pay. Treat every change as money.

- Keep `ledger.ts` pure: no database, no dates from the clock, no I/O.
  Callers pass everything in.
- The rules, as in PLAN.md:
  - `billedHoursFor`: round up to whole hours per started hour. ≤ 0 minutes
    is rejected.
  - `allocate`: oldest bank first, only from banks bought on or before the
    work date. An entry can be split across banks. The rest is overtime, and
    a later bank never covers earlier overtime.
  - `balance`: remaining hours, overtime, and uninvoiced overtime in SEK
    (ex moms).
  - `alertsToSend`: "low" when the threshold is crossed, "empty" at 0 or in
    overtime, each sent only once.
  - The lock: entries on or before the latest `invoicedThrough` can't be
    changed.
- Every change needs unit tests for the edge cases: exactly on the hour,
  1 minute over, 0 and negative minutes, an entry split across two banks,
  work dated before a bank was bought, overtime, a later bank after overtime,
  the threshold crossed exactly, and the locked period.
- The tests are the spec. If a rule changes, change the test first and say why.
