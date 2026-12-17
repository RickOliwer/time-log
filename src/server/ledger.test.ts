import { describe, expect, it } from "vite-plus/test";

import {
  alertsToSend,
  allocate,
  balance,
  isLocked,
  latestInvoicedThrough,
  overtimeAmountSek,
  type Bank,
  type OvertimeInvoice,
  type WorkEntry,
} from "./ledger.ts";

/** Hours as minutes, so the cases read like the work they describe. */
function h(hours: number, minutes = 0): number {
  return hours * 60 + minutes;
}

function bank(id: string, hours: number, purchasedAt: string): Bank {
  return { id, hours, purchasedAt };
}

function entry(id: string, workDate: string, minutesWorked: number): WorkEntry {
  return { id, workDate, minutesWorked };
}

function invoice(minutes: number, invoicedThrough: string): OvertimeInvoice {
  return { minutes, invoicedThrough };
}

describe("allocate", () => {
  it("draws the exact time worked: 2 h 10 min takes 2 h 10 min, not 3 h", () => {
    const result = allocate([bank("b1", 30, "2026-01-01")], [entry("e1", "2026-01-05", h(2, 10))]);

    expect(result.entries).toEqual([
      { entryId: "e1", fromBanks: [{ bankId: "b1", minutes: h(2, 10) }], overtimeMinutes: 0 },
    ]);
    expect(result.banks).toEqual([
      { bankId: "b1", hours: 30, usedMinutes: h(2, 10), remainingMinutes: h(27, 50) },
    ]);
    expect(result.overtimeMinutes).toBe(0);
  });

  it.each([
    [1, h(9, 59)],
    [59, h(9, 1)],
    [60, h(9)],
    [61, h(8, 59)],
  ])("draws %i minutes from a 10 h bank, leaving %i minutes", (minutes, left) => {
    const result = allocate([bank("b1", 10, "2026-01-01")], [entry("e1", "2026-01-05", minutes)]);

    expect(result.banks[0]?.remainingMinutes).toBe(left);
  });

  it("uses a bank down to exactly zero without overtime", () => {
    const result = allocate([bank("b1", 4, "2026-01-01")], [entry("e1", "2026-01-05", h(4))]);

    expect(result.banks[0]?.remainingMinutes).toBe(0);
    expect(result.overtimeMinutes).toBe(0);
  });

  it("makes one minute of overtime when an entry is one minute too big", () => {
    const result = allocate([bank("b1", 4, "2026-01-01")], [entry("e1", "2026-01-05", h(4, 1))]);

    expect(result.entries[0]).toEqual({
      entryId: "e1",
      fromBanks: [{ bankId: "b1", minutes: h(4) }],
      overtimeMinutes: 1,
    });
    expect(result.overtimeMinutes).toBe(1);
  });

  it("treats all of an entry as overtime when there is no bank", () => {
    const result = allocate([], [entry("e1", "2026-01-05", h(3, 10))]);

    expect(result.entries).toEqual([{ entryId: "e1", fromBanks: [], overtimeMinutes: h(3, 10) }]);
    expect(result.overtimeMinutes).toBe(h(3, 10));
  });

  it("returns nothing for no entries", () => {
    const result = allocate([bank("b1", 10, "2026-01-01")], []);

    expect(result.entries).toEqual([]);
    expect(result.overtimeMinutes).toBe(0);
    expect(result.banks[0]?.remainingMinutes).toBe(h(10));
  });

  it("splits one entry across two banks by the minute, oldest first", () => {
    const result = allocate(
      [bank("b2", 20, "2026-02-01"), bank("b1", 3, "2026-01-01")],
      [entry("e1", "2026-02-10", h(4, 30))],
    );

    expect(result.entries[0]).toEqual({
      entryId: "e1",
      fromBanks: [
        { bankId: "b1", minutes: h(3) },
        { bankId: "b2", minutes: h(1, 30) },
      ],
      overtimeMinutes: 0,
    });
    expect(result.banks).toEqual([
      { bankId: "b1", hours: 3, usedMinutes: h(3), remainingMinutes: 0 },
      { bankId: "b2", hours: 20, usedMinutes: h(1, 30), remainingMinutes: h(18, 30) },
    ]);
  });

  it("splits an entry across two banks and still has overtime when both run out", () => {
    const result = allocate(
      [bank("b1", 2, "2026-01-01"), bank("b2", 2, "2026-01-02")],
      [entry("e1", "2026-01-10", h(6, 45))],
    );

    expect(result.entries[0]?.fromBanks).toEqual([
      { bankId: "b1", minutes: h(2) },
      { bankId: "b2", minutes: h(2) },
    ]);
    expect(result.entries[0]?.overtimeMinutes).toBe(h(2, 45));
  });

  it("does not draw from a bank bought after the work date", () => {
    const result = allocate([bank("b1", 30, "2026-03-01")], [entry("e1", "2026-02-20", h(4))]);

    expect(result.entries[0]).toEqual({ entryId: "e1", fromBanks: [], overtimeMinutes: h(4) });
    expect(result.banks[0]?.remainingMinutes).toBe(h(30));
  });

  it("lets a bank bought on the work date cover that day", () => {
    const result = allocate([bank("b1", 30, "2026-03-01")], [entry("e1", "2026-03-01", h(4))]);

    expect(result.entries[0]?.overtimeMinutes).toBe(0);
    expect(result.banks[0]?.usedMinutes).toBe(h(4));
  });

  it("never lets a later bank cover earlier overtime", () => {
    const result = allocate(
      [bank("b1", 4, "2026-01-01"), bank("b2", 30, "2026-02-01")],
      [entry("early", "2026-01-10", h(6, 20)), entry("late", "2026-02-10", h(3))],
    );

    // 2 h 20 min of overtime on 10 January stays overtime, even though b2 is bought afterwards.
    expect(result.entries[0]).toEqual({
      entryId: "early",
      fromBanks: [{ bankId: "b1", minutes: h(4) }],
      overtimeMinutes: h(2, 20),
    });
    // The new bank starts full for later work.
    expect(result.entries[1]).toEqual({
      entryId: "late",
      fromBanks: [{ bankId: "b2", minutes: h(3) }],
      overtimeMinutes: 0,
    });
    expect(result.banks[1]?.remainingMinutes).toBe(h(27));
    expect(result.overtimeMinutes).toBe(h(2, 20));
  });

  it("handles work dated before a bank was bought, while an older bank still has hours", () => {
    const result = allocate(
      [bank("b1", 10, "2026-01-01"), bank("b2", 10, "2026-02-01")],
      [entry("e1", "2026-01-20", h(3))],
    );

    expect(result.entries[0]?.fromBanks).toEqual([{ bankId: "b1", minutes: h(3) }]);
    expect(result.banks[1]?.usedMinutes).toBe(0);
  });

  it("allocates by work date, not by the order the entries are given", () => {
    // The 5 h entry is dated first, so it takes the bank's 5 hours. The later 1 h entry is overtime.
    const result = allocate(
      [bank("b1", 5, "2026-01-01")],
      [entry("later", "2026-01-20", h(1)), entry("earlier", "2026-01-10", h(5))],
    );

    expect(result.entries.map((e) => e.entryId)).toEqual(["earlier", "later"]);
    expect(result.entries[0]?.overtimeMinutes).toBe(0);
    expect(result.entries[1]?.overtimeMinutes).toBe(h(1));
  });

  it("keeps the given order for entries on the same date", () => {
    const result = allocate(
      [bank("b1", 4, "2026-01-01")],
      [entry("first", "2026-01-10", h(3)), entry("second", "2026-01-10", h(3))],
    );

    expect(result.entries.map((e) => e.entryId)).toEqual(["first", "second"]);
    expect(result.entries[0]?.overtimeMinutes).toBe(0);
    expect(result.entries[1]?.overtimeMinutes).toBe(h(2));
  });

  it("keeps the given order for banks bought on the same date", () => {
    const result = allocate(
      [bank("a", 2, "2026-01-01"), bank("b", 2, "2026-01-01")],
      [entry("e1", "2026-01-10", h(3))],
    );

    expect(result.entries[0]?.fromBanks).toEqual([
      { bankId: "a", minutes: h(2) },
      { bankId: "b", minutes: h(1) },
    ]);
  });

  it("does not change its inputs", () => {
    const banks = [bank("b2", 5, "2026-02-01"), bank("b1", 5, "2026-01-01")];
    const entries = [entry("e2", "2026-02-05", 60), entry("e1", "2026-01-05", 60)];

    allocate(banks, entries);

    expect(banks.map((b) => b.id)).toEqual(["b2", "b1"]);
    expect(entries.map((e) => e.id)).toEqual(["e2", "e1"]);
  });

  it.each([0, -5, 2.5])("rejects a bank of %s hours", (hours) => {
    expect(() => allocate([bank("b1", hours, "2026-01-01")], [])).toThrow(RangeError);
  });

  it.each([0, -1, -60, 0.5, 59.9, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects an entry of %s minutes",
    (minutes) => {
      expect(() => allocate([], [entry("e1", "2026-01-01", minutes)])).toThrow(RangeError);
    },
  );

  it.each(["2026-1-5", "2026/01/05", "05-01-2026", "2026-01-05T10:00:00Z", ""])(
    "rejects the date %j",
    (date) => {
      expect(() => allocate([bank("b1", 5, date)], [])).toThrow(RangeError);
      expect(() => allocate([], [entry("e1", date, 60)])).toThrow(RangeError);
    },
  );
});

describe("overtimeAmountSek", () => {
  it.each([
    [h(2), 1250, 2500],
    [h(1, 10), 1250, 1458], // 1458.33 rounds down
    [h(0, 30), 1250, 625],
    [1, 1250, 21], // 20.83 rounds up
    [3, 1250, 63], // 62.5 rounds half up
    [h(3), 0, 0],
  ])("prices %i minutes at %i SEK/h as %i SEK", (minutes, rateSek, amount) => {
    expect(overtimeAmountSek(minutes, rateSek)).toBe(amount);
  });

  it.each([
    [-1, 1250],
    [1.5, 1250],
    [60, -1],
    [60, 12.5],
  ])("rejects %s minutes at %s SEK/h", (minutes, rateSek) => {
    expect(() => overtimeAmountSek(minutes, rateSek)).toThrow(RangeError);
  });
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
      purchasedMinutes: h(30),
      usedMinutes: 0,
      remainingMinutes: h(30),
      overtimeMinutes: 0,
      invoicedOvertimeMinutes: 0,
      uninvoicedOvertimeMinutes: 0,
      uninvoicedOvertimeSek: 0,
    });
  });

  it("subtracts a 3 h 10 min entry as exactly 3 h 10 min", () => {
    const result = balance({
      banks: [bank("b1", 30, "2026-01-01")],
      entries: [entry("e1", "2026-01-05", h(3, 10))],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.usedMinutes).toBe(h(3, 10));
    expect(result.remainingMinutes).toBe(h(26, 50));
  });

  it("sums remaining time over several banks", () => {
    const result = balance({
      banks: [bank("b1", 10, "2026-01-01"), bank("b2", 20, "2026-02-01")],
      entries: [entry("e1", "2026-02-05", h(12, 15))],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.purchasedMinutes).toBe(h(30));
    expect(result.usedMinutes).toBe(h(12, 15));
    expect(result.remainingMinutes).toBe(h(17, 45));
    expect(result.banks.map((b) => b.remainingMinutes)).toEqual([0, h(17, 45)]);
  });

  it("prices uninvoiced overtime by the minute, in whole SEK", () => {
    const result = balance({
      banks: [bank("b1", 4, "2026-01-01")],
      entries: [entry("e1", "2026-01-05", h(5, 10))],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.remainingMinutes).toBe(0);
    expect(result.overtimeMinutes).toBe(h(1, 10));
    expect(result.uninvoicedOvertimeMinutes).toBe(h(1, 10));
    expect(result.uninvoicedOvertimeSek).toBe(1458);
  });

  it("uses the rate it is given, not a fixed one", () => {
    const result = balance({
      banks: [],
      entries: [entry("e1", "2026-01-05", h(3))],
      invoices: [],
      hourlyRateSek: 1000,
    });

    expect(result.uninvoicedOvertimeSek).toBe(3000);
  });

  it("subtracts invoiced overtime from what is still to invoice", () => {
    const result = balance({
      banks: [bank("b1", 4, "2026-01-01")],
      entries: [entry("e1", "2026-01-05", h(6)), entry("e2", "2026-02-05", h(3, 30))],
      invoices: [invoice(h(2), "2026-01-31")],
      hourlyRateSek: 1250,
    });

    expect(result.overtimeMinutes).toBe(h(5, 30));
    expect(result.invoicedOvertimeMinutes).toBe(h(2));
    expect(result.uninvoicedOvertimeMinutes).toBe(h(3, 30));
    expect(result.uninvoicedOvertimeSek).toBe(4375);
  });

  it("owes nothing when all overtime is invoiced", () => {
    const result = balance({
      banks: [],
      entries: [entry("e1", "2026-01-05", h(2, 5))],
      invoices: [invoice(h(2, 5), "2026-01-31")],
      hourlyRateSek: 1250,
    });

    expect(result.uninvoicedOvertimeMinutes).toBe(0);
    expect(result.uninvoicedOvertimeSek).toBe(0);
  });

  it("keeps old overtime separate when a new bank is bought: the new bank is still full", () => {
    const result = balance({
      banks: [bank("b1", 4, "2026-01-01"), bank("b2", 30, "2026-02-01")],
      entries: [entry("e1", "2026-01-10", h(6))],
      invoices: [],
      hourlyRateSek: 1250,
    });

    expect(result.remainingMinutes).toBe(h(30));
    expect(result.overtimeMinutes).toBe(h(2));
    expect(result.uninvoicedOvertimeSek).toBe(2500);
  });

  it("refuses to report when more overtime is invoiced than was worked", () => {
    expect(() =>
      balance({
        banks: [],
        entries: [entry("e1", "2026-01-05", h(2, 10))],
        invoices: [invoice(h(3), "2026-01-31")],
        hourlyRateSek: 1250,
      }),
    ).toThrow(RangeError);
  });

  it.each([-1, 12.5, Number.NaN])("rejects the hourly rate %s", (hourlyRateSek) => {
    expect(() => balance({ banks: [], entries: [], invoices: [], hourlyRateSek })).toThrow(
      RangeError,
    );
  });

  it("rejects an invoice of zero or fractional minutes", () => {
    for (const minutes of [0, -1, 1.5]) {
      expect(() =>
        balance({
          banks: [],
          entries: [entry("e1", "2026-01-05", h(5))],
          invoices: [invoice(minutes, "2026-01-31")],
          hourlyRateSek: 1250,
        }),
      ).toThrow(RangeError);
    }
  });
});

describe("alertsToSend", () => {
  const threshold = 5;

  function alerts(before: number, after: number, alreadySent: ("low" | "empty")[] = []) {
    return alertsToSend({
      remainingMinutesBefore: before,
      remainingMinutesAfter: after,
      thresholdHours: threshold,
      alreadySent,
    });
  }

  it("sends nothing while the balance stays above the threshold", () => {
    expect(alerts(h(20), h(16))).toEqual([]);
  });

  it("sends 'low' when the balance drops below the threshold", () => {
    expect(alerts(h(8), h(4, 50))).toEqual(["low"]);
  });

  it("sends 'low' when the balance lands exactly on the threshold", () => {
    expect(alerts(h(8), h(5))).toEqual(["low"]);
  });

  it("sends nothing when the balance is one minute above the threshold", () => {
    expect(alerts(h(8), h(5, 1))).toEqual([]);
  });

  it("sends nothing when it was already at the threshold before", () => {
    expect(alerts(h(5), h(3))).toEqual([]);
  });

  it("sends 'low' when it was one minute above the threshold before", () => {
    expect(alerts(h(5, 1), h(5))).toEqual(["low"]);
  });

  it("sends 'empty' when the balance reaches exactly zero", () => {
    expect(alerts(h(3), 0, ["low"])).toEqual(["empty"]);
  });

  it("sends nothing while a minute is left", () => {
    expect(alerts(h(3), 1, ["low"])).toEqual([]);
  });

  it("sends only 'empty' when one entry jumps from above the threshold to overtime", () => {
    expect(alerts(h(8), 0)).toEqual(["empty"]);
  });

  it("sends nothing once the customer is already in overtime", () => {
    expect(alerts(0, 0)).toEqual([]);
  });

  it("sends each kind only once", () => {
    expect(alerts(h(8), h(4), ["low"])).toEqual([]);
    expect(alerts(h(3), 0, ["empty"])).toEqual([]);
  });

  it("sends nothing when the balance goes up", () => {
    expect(alerts(h(2), h(32))).toEqual([]);
  });

  it("never sends 'low' with a threshold of zero", () => {
    expect(
      alertsToSend({
        remainingMinutesBefore: h(3),
        remainingMinutesAfter: h(1),
        thresholdHours: 0,
        alreadySent: [],
      }),
    ).toEqual([]);
  });

  it.each([
    { remainingMinutesBefore: -1, remainingMinutesAfter: 0, thresholdHours: 5 },
    { remainingMinutesBefore: 240, remainingMinutesAfter: 1.5, thresholdHours: 5 },
    { remainingMinutesBefore: 240, remainingMinutesAfter: 60, thresholdHours: -1 },
  ])("rejects %j", (input) => {
    expect(() => alertsToSend({ ...input, alreadySent: [] })).toThrow(RangeError);
  });
});

describe("locking", () => {
  const invoices = [
    invoice(h(2), "2026-01-31"),
    invoice(h(1), "2026-03-31"),
    invoice(h(1), "2026-02-28"),
  ];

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
