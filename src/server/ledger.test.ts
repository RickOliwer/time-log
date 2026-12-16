import { describe, expect, it } from "vite-plus/test";

import {
  alertsToSend,
  allocate,
  balance,
  billedHoursFor,
  isLocked,
  latestInvoicedThrough,
  type Bank,
  type OvertimeInvoice,
  type WorkEntry,
} from "./ledger.ts";

function bank(id: string, hours: number, purchasedAt: string): Bank {
  return { id, hours, purchasedAt };
}

function entry(id: string, workDate: string, billedHours: number): WorkEntry {
  return { id, workDate, billedHours };
}

function invoice(hours: number, invoicedThrough: string): OvertimeInvoice {
  return { hours, invoicedThrough };
}

describe("billedHoursFor", () => {
  it.each([
    [1, 1],
    [59, 1],
    [60, 1],
    [61, 2],
    [120, 2],
    [121, 3],
    [190, 4], // 3 h 10 min is billed as 4 h
  ])("bills %i minutes as %i hours", (minutes, hours) => {
    expect(billedHoursFor(minutes)).toBe(hours);
  });

  it.each([0, -1, -60])("rejects %i minutes", (minutes) => {
    expect(() => billedHoursFor(minutes)).toThrow(RangeError);
  });

  it.each([0.5, 59.9, Number.NaN, Number.POSITIVE_INFINITY])("rejects %s minutes", (minutes) => {
    expect(() => billedHoursFor(minutes)).toThrow(RangeError);
  });
});

describe("allocate", () => {
  it("draws an entry from a bank that has enough hours", () => {
    const result = allocate([bank("b1", 30, "2026-01-01")], [entry("e1", "2026-01-05", 4)]);

    expect(result.entries).toEqual([
      { entryId: "e1", fromBanks: [{ bankId: "b1", hours: 4 }], overtimeHours: 0 },
    ]);
    expect(result.banks).toEqual([{ bankId: "b1", hours: 30, usedHours: 4, remainingHours: 26 }]);
    expect(result.overtimeHours).toBe(0);
  });

  it("uses a bank down to exactly zero without overtime", () => {
    const result = allocate([bank("b1", 4, "2026-01-01")], [entry("e1", "2026-01-05", 4)]);

    expect(result.banks[0]?.remainingHours).toBe(0);
    expect(result.overtimeHours).toBe(0);
  });

  it("makes one hour of overtime when an entry is one hour too big", () => {
    const result = allocate([bank("b1", 4, "2026-01-01")], [entry("e1", "2026-01-05", 5)]);

    expect(result.entries[0]).toEqual({
      entryId: "e1",
      fromBanks: [{ bankId: "b1", hours: 4 }],
      overtimeHours: 1,
    });
    expect(result.overtimeHours).toBe(1);
  });

  it("treats all of an entry as overtime when there is no bank", () => {
    const result = allocate([], [entry("e1", "2026-01-05", 3)]);

    expect(result.entries).toEqual([{ entryId: "e1", fromBanks: [], overtimeHours: 3 }]);
    expect(result.overtimeHours).toBe(3);
  });

  it("returns nothing for no entries", () => {
    const result = allocate([bank("b1", 10, "2026-01-01")], []);

    expect(result.entries).toEqual([]);
    expect(result.overtimeHours).toBe(0);
    expect(result.banks[0]?.remainingHours).toBe(10);
  });

  it("splits one entry across two banks, oldest first", () => {
    const result = allocate(
      [bank("b2", 20, "2026-02-01"), bank("b1", 3, "2026-01-01")],
      [entry("e1", "2026-02-10", 5)],
    );

    expect(result.entries[0]).toEqual({
      entryId: "e1",
      fromBanks: [
        { bankId: "b1", hours: 3 },
        { bankId: "b2", hours: 2 },
      ],
      overtimeHours: 0,
    });
    expect(result.banks).toEqual([
      { bankId: "b1", hours: 3, usedHours: 3, remainingHours: 0 },
      { bankId: "b2", hours: 20, usedHours: 2, remainingHours: 18 },
    ]);
  });

  it("splits an entry across two banks and still has overtime when both run out", () => {
    const result = allocate(
      [bank("b1", 2, "2026-01-01"), bank("b2", 2, "2026-01-02")],
      [entry("e1", "2026-01-10", 7)],
    );

    expect(result.entries[0]?.fromBanks).toEqual([
      { bankId: "b1", hours: 2 },
      { bankId: "b2", hours: 2 },
    ]);
    expect(result.entries[0]?.overtimeHours).toBe(3);
  });

  it("does not draw from a bank bought after the work date", () => {
    const result = allocate([bank("b1", 30, "2026-03-01")], [entry("e1", "2026-02-20", 4)]);

    expect(result.entries[0]).toEqual({ entryId: "e1", fromBanks: [], overtimeHours: 4 });
    expect(result.banks[0]?.remainingHours).toBe(30);
  });

  it("lets a bank bought on the work date cover that day", () => {
    const result = allocate([bank("b1", 30, "2026-03-01")], [entry("e1", "2026-03-01", 4)]);

    expect(result.entries[0]?.overtimeHours).toBe(0);
    expect(result.banks[0]?.usedHours).toBe(4);
  });

  it("never lets a later bank cover earlier overtime", () => {
    const result = allocate(
      [bank("b1", 4, "2026-01-01"), bank("b2", 30, "2026-02-01")],
      [entry("early", "2026-01-10", 6), entry("late", "2026-02-10", 3)],
    );

    // Two hours of overtime on 10 January stay overtime, even though b2 is bought afterwards.
    expect(result.entries[0]).toEqual({
      entryId: "early",
      fromBanks: [{ bankId: "b1", hours: 4 }],
      overtimeHours: 2,
    });
    // The new bank starts full for later work.
    expect(result.entries[1]).toEqual({
      entryId: "late",
      fromBanks: [{ bankId: "b2", hours: 3 }],
      overtimeHours: 0,
    });
    expect(result.banks[1]?.remainingHours).toBe(27);
    expect(result.overtimeHours).toBe(2);
  });

  it("handles work dated before a bank was bought, while an older bank still has hours", () => {
    const result = allocate(
      [bank("b1", 10, "2026-01-01"), bank("b2", 10, "2026-02-01")],
      [entry("e1", "2026-01-20", 3)],
    );

    expect(result.entries[0]?.fromBanks).toEqual([{ bankId: "b1", hours: 3 }]);
    expect(result.banks[1]?.usedHours).toBe(0);
  });

  it("allocates by work date, not by the order the entries are given", () => {
    // The 5 h entry is dated first, so it takes the bank's 5 hours. The later 1 h entry is overtime.
    const result = allocate(
      [bank("b1", 5, "2026-01-01")],
      [entry("later", "2026-01-20", 1), entry("earlier", "2026-01-10", 5)],
    );

    expect(result.entries.map((e) => e.entryId)).toEqual(["earlier", "later"]);
    expect(result.entries[0]?.overtimeHours).toBe(0);
    expect(result.entries[1]?.overtimeHours).toBe(1);
  });

  it("keeps the given order for entries on the same date", () => {
    const result = allocate(
      [bank("b1", 4, "2026-01-01")],
      [entry("first", "2026-01-10", 3), entry("second", "2026-01-10", 3)],
    );

    expect(result.entries.map((e) => e.entryId)).toEqual(["first", "second"]);
    expect(result.entries[0]?.overtimeHours).toBe(0);
    expect(result.entries[1]?.overtimeHours).toBe(2);
  });

  it("keeps the given order for banks bought on the same date", () => {
    const result = allocate(
      [bank("a", 2, "2026-01-01"), bank("b", 2, "2026-01-01")],
      [entry("e1", "2026-01-10", 3)],
    );

    expect(result.entries[0]?.fromBanks).toEqual([
      { bankId: "a", hours: 2 },
      { bankId: "b", hours: 1 },
    ]);
  });

  it("does not change its inputs", () => {
    const banks = [bank("b2", 5, "2026-02-01"), bank("b1", 5, "2026-01-01")];
    const entries = [entry("e2", "2026-02-05", 1), entry("e1", "2026-01-05", 1)];

    allocate(banks, entries);

    expect(banks.map((b) => b.id)).toEqual(["b2", "b1"]);
    expect(entries.map((e) => e.id)).toEqual(["e2", "e1"]);
  });

  it.each([0, -5, 2.5])("rejects a bank of %s hours", (hours) => {
    expect(() => allocate([bank("b1", hours, "2026-01-01")], [])).toThrow(RangeError);
  });

  it.each([0, -1, 1.5])("rejects an entry billed %s hours", (billedHours) => {
    expect(() => allocate([], [entry("e1", "2026-01-01", billedHours)])).toThrow(RangeError);
  });

  it.each(["2026-1-5", "2026/01/05", "05-01-2026", "2026-01-05T10:00:00Z", ""])(
    "rejects the date %j",
    (date) => {
      expect(() => allocate([bank("b1", 5, date)], [])).toThrow(RangeError);
      expect(() => allocate([], [entry("e1", date, 1)])).toThrow(RangeError);
    },
  );
});

describe("balance", () => {
  it("reports a fresh bank with nothing used", () => {
    const result = balance({
      banks: [bank("b1", 30, "2026-01-01")],
      entries: [],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result).toMatchObject({
      purchasedHours: 30,
      usedHours: 0,
      remainingHours: 30,
      overtimeHours: 0,
      invoicedOvertimeHours: 0,
      uninvoicedOvertimeHours: 0,
      uninvoicedOvertimeSek: 0,
    });
  });

  it("subtracts the billed hours of a 3 h 10 min entry as 4 hours", () => {
    const result = balance({
      banks: [bank("b1", 30, "2026-01-01")],
      entries: [entry("e1", "2026-01-05", billedHoursFor(190))],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.usedHours).toBe(4);
    expect(result.remainingHours).toBe(26);
  });

  it("sums remaining hours over several banks", () => {
    const result = balance({
      banks: [bank("b1", 10, "2026-01-01"), bank("b2", 20, "2026-02-01")],
      entries: [entry("e1", "2026-02-05", 12)],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.purchasedHours).toBe(30);
    expect(result.usedHours).toBe(12);
    expect(result.remainingHours).toBe(18);
    expect(result.banks.map((b) => b.remainingHours)).toEqual([0, 18]);
  });

  it("prices uninvoiced overtime at the hourly rate in whole SEK", () => {
    const result = balance({
      banks: [bank("b1", 4, "2026-01-01")],
      entries: [entry("e1", "2026-01-05", 6)],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.remainingHours).toBe(0);
    expect(result.overtimeHours).toBe(2);
    expect(result.uninvoicedOvertimeHours).toBe(2);
    expect(result.uninvoicedOvertimeSek).toBe(2500);
  });

  it("uses the rate it is given, not a fixed one", () => {
    const result = balance({
      banks: [],
      entries: [entry("e1", "2026-01-05", 3)],
      invoices: [],
      hourlyRateSek: 1000,
    });

    expect(result.uninvoicedOvertimeSek).toBe(3000);
  });

  it("subtracts invoiced overtime from what is still to invoice", () => {
    const result = balance({
      banks: [bank("b1", 4, "2026-01-01")],
      entries: [entry("e1", "2026-01-05", 6), entry("e2", "2026-02-05", 3)],
      invoices: [invoice(2, "2026-01-31")],
      hourlyRateSek: 1250,
    });

    expect(result.overtimeHours).toBe(5);
    expect(result.invoicedOvertimeHours).toBe(2);
    expect(result.uninvoicedOvertimeHours).toBe(3);
    expect(result.uninvoicedOvertimeSek).toBe(3750);
  });

  it("owes nothing when all overtime is invoiced", () => {
    const result = balance({
      banks: [],
      entries: [entry("e1", "2026-01-05", 2)],
      invoices: [invoice(2, "2026-01-31")],
      hourlyRateSek: 1250,
    });

    expect(result.uninvoicedOvertimeHours).toBe(0);
    expect(result.uninvoicedOvertimeSek).toBe(0);
  });

  it("keeps old overtime separate when a new bank is bought: the new bank is still full", () => {
    const result = balance({
      banks: [bank("b1", 4, "2026-01-01"), bank("b2", 30, "2026-02-01")],
      entries: [entry("e1", "2026-01-10", 6)],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.remainingHours).toBe(30);
    expect(result.overtimeHours).toBe(2);
    expect(result.uninvoicedOvertimeSek).toBe(2500);
  });

  it("refuses to report when more overtime is invoiced than was worked", () => {
    expect(() =>
      balance({
        banks: [bank("b1", 10, "2026-01-01")],
        entries: [entry("e1", "2026-01-05", 2)],
        invoices: [invoice(1, "2026-01-31")],
        hourlyRateSek: 1250,
      }),
    ).toThrow(RangeError);
  });

  it.each([-1, 12.5, Number.NaN])("rejects the hourly rate %s", (hourlyRateSek) => {
    expect(() => balance({ banks: [], entries: [], invoices: [], hourlyRateSek })).toThrow(
      RangeError,
    );
  });

  it("rejects an invoice of zero or fractional hours", () => {
    for (const hours of [0, -1, 1.5]) {
      expect(() =>
        balance({
          banks: [],
          entries: [entry("e1", "2026-01-05", 5)],
          invoices: [invoice(hours, "2026-01-31")],
          hourlyRateSek: 1250,
        }),
      ).toThrow(RangeError);
    }
  });
});

describe("alertsToSend", () => {
  const threshold = 5;

  it("sends nothing while the balance stays above the threshold", () => {
    expect(
      alertsToSend({
        remainingBefore: 20,
        remainingAfter: 16,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it("sends 'low' when the balance drops below the threshold", () => {
    expect(
      alertsToSend({
        remainingBefore: 8,
        remainingAfter: 4,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual(["low"]);
  });

  it("sends 'low' when the balance lands exactly on the threshold", () => {
    expect(
      alertsToSend({
        remainingBefore: 8,
        remainingAfter: 5,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual(["low"]);
  });

  it("sends nothing when the balance is just above the threshold", () => {
    expect(
      alertsToSend({
        remainingBefore: 8,
        remainingAfter: 6,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it("sends nothing when it was already at the threshold before", () => {
    expect(
      alertsToSend({
        remainingBefore: 5,
        remainingAfter: 3,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it("sends 'empty' when the balance reaches exactly zero", () => {
    expect(
      alertsToSend({
        remainingBefore: 3,
        remainingAfter: 0,
        thresholdHours: threshold,
        alreadySent: ["low"],
      }),
    ).toEqual(["empty"]);
  });

  it("sends only 'empty' when one entry jumps from above the threshold to overtime", () => {
    expect(
      alertsToSend({
        remainingBefore: 8,
        remainingAfter: 0,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual(["empty"]);
  });

  it("sends nothing once the customer is already in overtime", () => {
    expect(
      alertsToSend({
        remainingBefore: 0,
        remainingAfter: 0,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it("sends each kind only once", () => {
    expect(
      alertsToSend({
        remainingBefore: 8,
        remainingAfter: 4,
        thresholdHours: threshold,
        alreadySent: ["low"],
      }),
    ).toEqual([]);
    expect(
      alertsToSend({
        remainingBefore: 3,
        remainingAfter: 0,
        thresholdHours: threshold,
        alreadySent: ["empty"],
      }),
    ).toEqual([]);
  });

  it("sends nothing when the balance goes up", () => {
    expect(
      alertsToSend({
        remainingBefore: 2,
        remainingAfter: 32,
        thresholdHours: threshold,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it("never sends 'low' with a threshold of zero", () => {
    expect(
      alertsToSend({
        remainingBefore: 3,
        remainingAfter: 1,
        thresholdHours: 0,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it.each([
    { remainingBefore: -1, remainingAfter: 0, thresholdHours: 5 },
    { remainingBefore: 4, remainingAfter: 1.5, thresholdHours: 5 },
    { remainingBefore: 4, remainingAfter: 1, thresholdHours: -1 },
  ])("rejects %j", (input) => {
    expect(() => alertsToSend({ ...input, alreadySent: [] })).toThrow(RangeError);
  });
});

describe("locking", () => {
  const invoices = [invoice(2, "2026-01-31"), invoice(1, "2026-03-31"), invoice(1, "2026-02-28")];

  it("finds the latest invoiced date, whatever the order", () => {
    expect(latestInvoicedThrough(invoices)).toBe("2026-03-31");
  });

  it("has no locked period before the first invoice", () => {
    expect(latestInvoicedThrough([])).toBeNull();
    expect(isLocked("2020-01-01", [])).toBe(false);
  });

  it("locks the invoiced date itself", () => {
    expect(isLocked("2026-03-31", invoices)).toBe(true);
  });

  it("locks every date before the latest invoiced date", () => {
    expect(isLocked("2026-01-15", invoices)).toBe(true);
  });

  it("leaves the day after the latest invoiced date open", () => {
    expect(isLocked("2026-04-01", invoices)).toBe(false);
  });

  it("rejects a malformed date", () => {
    expect(() => isLocked("31/03/2026", invoices)).toThrow(RangeError);
  });
});
