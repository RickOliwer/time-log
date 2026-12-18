import { describe, expect, it } from "vite-plus/test";

import type { Bank, OvertimeInvoice, WorkEntry } from "./ledger.ts";
import {
  checkAddBank,
  checkDeleteBank,
  checkEditBank,
  type CustomerLedger,
  type RuleResult,
} from "./timebank-rules.ts";

const bank = (id: string, hours: number, purchasedAt: string): Bank => ({ id, hours, purchasedAt });
/** Work of whole hours; the ledger counts it in minutes. */
const entry = (id: string, workDate: string, hours: number): WorkEntry => ({
  id,
  workDate,
  minutesWorked: hours * 60,
});

function ledger(parts: Partial<CustomerLedger> = {}): CustomerLedger {
  return { banks: [], entries: [], invoices: [], hourlyRateSek: 1250, ...parts };
}

function message(result: RuleResult): string {
  return result.ok ? "" : result.message;
}

/** 1 h bank bought in January, 2 h of work on the 10th: 1 h overtime, invoiced through 31 Jan. */
const invoicedOvertime: CustomerLedger = ledger({
  banks: [bank("jan", 1, "2026-01-01")],
  entries: [entry("e1", "2026-01-10", 2)],
  invoices: [{ minutes: 60, invoicedThrough: "2026-01-31" } satisfies OvertimeInvoice],
});

describe("checkAddBank", () => {
  it("allows the first bank of a customer", () => {
    expect(checkAddBank(ledger(), bank("a", 30, "2026-03-01"))).toEqual({ ok: true });
  });

  it("allows a bank on any date when nothing is invoiced", () => {
    expect(
      checkAddBank(ledger({ banks: [bank("a", 10, "2026-03-01")] }), bank("b", 5, "2025-01-01")).ok,
    ).toBe(true);
  });

  it("refuses a bank dated before the latest invoiced-through date", () => {
    const result = checkAddBank(invoicedOvertime, bank("new", 10, "2026-01-15"));

    expect(result.ok).toBe(false);
    expect(message(result)).toContain("redan är fakturerad (till och med 2026-01-31)");
  });

  it("refuses a bank dated exactly on the invoiced-through date", () => {
    expect(checkAddBank(invoicedOvertime, bank("new", 10, "2026-01-31")).ok).toBe(false);
  });

  it("allows a bank the day after the invoiced-through date", () => {
    expect(checkAddBank(invoicedOvertime, bank("new", 10, "2026-02-01"))).toEqual({ ok: true });
  });

  it("uses the latest of several invoices", () => {
    const twoInvoices = ledger({
      ...invoicedOvertime,
      invoices: [
        { minutes: 60, invoicedThrough: "2026-01-31" },
        { minutes: 60, invoicedThrough: "2026-03-31" },
      ],
      entries: [entry("e1", "2026-01-10", 2), entry("e2", "2026-03-10", 1)],
      banks: [bank("jan", 1, "2026-01-01")],
    });

    expect(checkAddBank(twoInvoices, bank("new", 10, "2026-03-01")).ok).toBe(false);
    expect(checkAddBank(twoInvoices, bank("new", 10, "2026-04-01")).ok).toBe(true);
  });
});

describe("checkEditBank", () => {
  const base = ledger({
    banks: [bank("a", 30, "2026-03-01")],
    entries: [entry("e1", "2026-03-05", 4)],
  });

  it("allows changing hours, price and date of an unlocked bank", () => {
    expect(checkEditBank(base, bank("a", 40, "2026-03-02"))).toEqual({ ok: true });
  });

  it("allows lowering the hours below what has been used: the rest becomes overtime", () => {
    expect(checkEditBank(base, bank("a", 2, "2026-03-01"))).toEqual({ ok: true });
  });

  it("refuses a bank that does not exist", () => {
    expect(message(checkEditBank(base, bank("zzz", 1, "2026-03-01")))).toBe(
      "Timbanken finns inte.",
    );
  });

  it("refuses to edit a bank bought in an invoiced period", () => {
    const result = checkEditBank(invoicedOvertime, bank("jan", 5, "2026-01-01"));

    expect(message(result)).toContain("kan inte ändras");
  });

  it("refuses to move a bank into an invoiced period", () => {
    const withLaterBank = ledger({
      ...invoicedOvertime,
      banks: [...invoicedOvertime.banks, bank("feb", 10, "2026-02-10")],
    });

    const result = checkEditBank(withLaterBank, bank("feb", 10, "2026-01-20"));

    expect(message(result)).toContain("redan är fakturerad (till och med 2026-01-31)");
  });

  it("refuses an edit that would leave more overtime invoiced than worked", () => {
    // A later bank, bought after the lock, whose date is moved so that it would cover January's
    // overtime... that is refused by the date rule. Here the hours change instead: bank "feb" is
    // bought after the lock, so it can't cover January, and raising it changes nothing. Use a
    // direct case: invoiced 1 h, but only 1 h of overtime exists after the edit.
    const ledgerWithTwoBanks = ledger({
      banks: [bank("a", 10, "2026-03-01"), bank("b", 5, "2026-03-01")],
      entries: [entry("e1", "2026-04-01", 16)],
      invoices: [{ minutes: 60, invoicedThrough: "2026-02-28" }],
    });

    // 16 h of work against 15 h of banks is 1 h overtime. Raising bank "a" to 11 h removes it,
    // which leaves the invoice for 1 h of overtime that no longer exists.
    const result = checkEditBank(ledgerWithTwoBanks, bank("a", 11, "2026-03-01"));

    expect(message(result)).toContain("mer fakturerad övertid än arbetad övertid");
  });
});

describe("checkDeleteBank", () => {
  const unused = ledger({ banks: [bank("a", 30, "2026-03-01")] });

  it("allows deleting a bank nobody has worked against", () => {
    expect(checkDeleteBank(unused, "a", { hasAlerts: false, monthlyActive: false })).toEqual({
      ok: true,
    });
  });

  it("refuses a bank that does not exist", () => {
    expect(
      message(checkDeleteBank(unused, "zzz", { hasAlerts: false, monthlyActive: false })),
    ).toBe("Timbanken finns inte.");
  });

  it("refuses a bank that has paid for even one hour, and says how many", () => {
    const used = ledger({
      banks: [bank("a", 30, "2026-03-01")],
      entries: [entry("e1", "2026-03-05", 1)],
    });

    expect(message(checkDeleteBank(used, "a", { hasAlerts: false, monthlyActive: false }))).toBe(
      "Timbanken har använts (1 h) och kan inte tas bort.",
    );
  });

  it("refuses a bank that has paid for even one minute, and says exactly how much", () => {
    const used = ledger({
      banks: [bank("a", 30, "2026-03-01")],
      entries: [{ id: "e1", workDate: "2026-03-05", minutesWorked: 70 }],
    });

    expect(message(checkDeleteBank(used, "a", { hasAlerts: false, monthlyActive: false }))).toBe(
      "Timbanken har använts (1 h 10 min) och kan inte tas bort.",
    );
  });

  it("allows deleting the newer bank when only the older one has been used", () => {
    const two = ledger({
      banks: [bank("old", 10, "2026-01-01"), bank("new", 10, "2026-02-01")],
      entries: [entry("e1", "2026-03-05", 4)],
    });

    expect(checkDeleteBank(two, "new", { hasAlerts: false, monthlyActive: false })).toEqual({
      ok: true,
    });
    expect(checkDeleteBank(two, "old", { hasAlerts: false, monthlyActive: false }).ok).toBe(false);
  });

  it("allows deleting a bank bought after the work it could not have covered", () => {
    const later = ledger({
      banks: [bank("late", 10, "2026-06-01")],
      entries: [entry("e1", "2026-03-05", 4)],
    });

    expect(checkDeleteBank(later, "late", { hasAlerts: false, monthlyActive: false })).toEqual({
      ok: true,
    });
  });

  it("refuses a bank in an invoiced period", () => {
    expect(
      message(checkDeleteBank(invoicedOvertime, "jan", { hasAlerts: false, monthlyActive: false })),
    ).toContain("kan inte ändras eller tas bort");
  });

  it("refuses a month's timbank while the monthly timbank is on, since it would come back", () => {
    expect(message(checkDeleteBank(unused, "a", { hasAlerts: false, monthlyActive: true }))).toBe(
      "Timbanken skapas av månadstimbanken och kan inte tas bort medan den är på. Stäng av månadstimbanken eller ändra timbanken i stället.",
    );
  });

  it("refuses a bank that has sent alerts, because the alerts are history", () => {
    expect(message(checkDeleteBank(unused, "a", { hasAlerts: true, monthlyActive: false }))).toBe(
      "Timbanken har skickat varningar och kan inte tas bort.",
    );
  });
});
