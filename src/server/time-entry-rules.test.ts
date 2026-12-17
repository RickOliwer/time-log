import { describe, expect, it } from "vite-plus/test";

import type { WorkEntry } from "./ledger.ts";
import { checkAddEntry, checkDeleteEntry, checkEditEntry } from "./time-entry-rules.ts";
import type { CustomerLedger, RuleResult } from "./timebank-rules.ts";

/** Work of whole hours; the ledger counts it in minutes. */
const entry = (id: string, workDate: string, hours: number): WorkEntry => ({
  id,
  workDate,
  minutesWorked: hours * 60,
});

function ledger(parts: Partial<CustomerLedger> = {}): CustomerLedger {
  return {
    banks: [{ id: "b", hours: 10, purchasedAt: "2026-01-01" }],
    entries: [],
    invoices: [],
    hourlyRateSek: 1250,
    ...parts,
  };
}

function message(result: RuleResult): string {
  return result.ok ? "" : result.message;
}

/** 1 h bank, 2 h of work on 10 January: 1 h overtime, invoiced through 31 January. */
const invoiced: CustomerLedger = ledger({
  banks: [{ id: "jan", hours: 1, purchasedAt: "2026-01-01" }],
  entries: [entry("old", "2026-01-10", 2), entry("new", "2026-02-10", 1)],
  invoices: [{ minutes: 60, invoicedThrough: "2026-01-31" }],
});

describe("checkAddEntry", () => {
  it("allows work when nothing is invoiced, on any date", () => {
    expect(checkAddEntry(ledger(), { workDate: "2025-06-01", minutesWorked: 180 })).toEqual({
      ok: true,
    });
  });

  it("allows work that turns into overtime", () => {
    expect(checkAddEntry(ledger(), { workDate: "2026-02-01", minutesWorked: 3000 })).toEqual({
      ok: true,
    });
  });

  it("refuses work on a date inside an invoiced period, and says through which date", () => {
    const result = checkAddEntry(invoiced, { workDate: "2026-01-15", minutesWorked: 60 });

    expect(message(result)).toContain("redan är fakturerad (till och med 2026-01-31)");
  });

  it("refuses work exactly on the invoiced-through date", () => {
    expect(checkAddEntry(invoiced, { workDate: "2026-01-31", minutesWorked: 60 }).ok).toBe(false);
  });

  it("allows work the day after the invoiced-through date", () => {
    expect(checkAddEntry(invoiced, { workDate: "2026-02-01", minutesWorked: 60 })).toEqual({
      ok: true,
    });
  });
});

describe("checkEditEntry", () => {
  const open = ledger({ entries: [entry("e1", "2026-02-01", 2)] });

  it("allows changing the time and the date of unlocked work", () => {
    expect(checkEditEntry(open, entry("e1", "2026-02-05", 4))).toEqual({ ok: true });
  });

  it("refuses an entry that does not exist", () => {
    expect(message(checkEditEntry(open, entry("zzz", "2026-02-01", 1)))).toBe("Posten finns inte.");
  });

  it("refuses to change work inside an invoiced period", () => {
    expect(message(checkEditEntry(invoiced, entry("old", "2026-01-10", 1)))).toContain(
      "kan inte ändras eller tas bort",
    );
  });

  it("refuses to move work into an invoiced period", () => {
    const result = checkEditEntry(invoiced, entry("new", "2026-01-20", 1));

    expect(message(result)).toContain("redan är fakturerad (till och med 2026-01-31)");
  });

  it("allows moving work to the day after the invoiced-through date", () => {
    expect(checkEditEntry(invoiced, entry("new", "2026-02-01", 1))).toEqual({ ok: true });
  });
});

describe("checkDeleteEntry", () => {
  it("allows deleting unlocked work", () => {
    const open = ledger({ entries: [entry("e1", "2026-02-01", 2)] });

    expect(checkDeleteEntry(open, "e1")).toEqual({ ok: true });
  });

  it("refuses an entry that does not exist", () => {
    expect(message(checkDeleteEntry(ledger(), "zzz"))).toBe("Posten finns inte.");
  });

  it("refuses to delete work inside an invoiced period", () => {
    expect(message(checkDeleteEntry(invoiced, "old"))).toContain("kan inte ändras eller tas bort");
  });

  it("refuses a change that would leave more overtime invoiced than worked", () => {
    // Data where the 1 invoiced overtime hour rests on work dated after the invoiced-through date.
    // Deleting that work would leave an invoice for overtime that no longer exists.
    const odd = ledger({
      banks: [{ id: "jan", hours: 1, purchasedAt: "2026-01-01" }],
      entries: [entry("e1", "2026-02-10", 2)],
      invoices: [{ minutes: 60, invoicedThrough: "2026-01-31" }],
    });

    expect(message(checkDeleteEntry(odd, "e1"))).toContain(
      "mer fakturerad övertid än arbetad övertid",
    );
  });
});
