import { describe, expect, it } from "vite-plus/test";

import { statusOf, summarizeCustomer } from "./customer-summary.ts";

/** Hours as minutes, so the cases read like the work they describe. */
function h(hours: number, minutes = 0): number {
  return hours * 60 + minutes;
}

const base = {
  id: "c1",
  name: "Acme AB",
  orgNr: null,
  hourlyRateSek: 1250,
  lowBalanceThresholdHours: 5,
  banks: [{ id: "b1", hours: 30, purchasedAt: "2026-01-01" }],
  entries: [],
  invoices: [],
};

describe("summarizeCustomer", () => {
  it("shows a fresh bank as ok with every hour left", () => {
    expect(summarizeCustomer(base)).toMatchObject({
      status: "ok",
      purchasedMinutes: h(30),
      remainingMinutes: h(30),
      uninvoicedOvertimeMinutes: 0,
      uninvoicedOvertimeSek: 0,
    });
  });

  it("shows a customer without a bank as none", () => {
    expect(summarizeCustomer({ ...base, banks: [] })).toMatchObject({
      status: "none",
      purchasedMinutes: 0,
    });
  });

  it("counts the exact time left across banks and what was used", () => {
    const result = summarizeCustomer({
      ...base,
      banks: [
        { id: "b1", hours: 30, purchasedAt: "2026-01-01" },
        { id: "b2", hours: 10, purchasedAt: "2026-02-01" },
      ],
      entries: [{ id: "e1", workDate: "2026-03-01", minutesWorked: h(12, 10) }],
    });

    expect(result).toMatchObject({
      purchasedMinutes: h(40),
      remainingMinutes: h(27, 50),
      status: "ok",
    });
  });

  it("shows overtime with its price at the customer's rate, ex moms", () => {
    const result = summarizeCustomer({
      ...base,
      entries: [{ id: "e1", workDate: "2026-03-01", minutesWorked: h(31, 10) }],
    });

    expect(result).toMatchObject({
      status: "overtime",
      remainingMinutes: 0,
      uninvoicedOvertimeMinutes: h(1, 10),
      uninvoicedOvertimeSek: 1458,
    });
  });

  it("does not call it overtime once the overtime is invoiced", () => {
    const result = summarizeCustomer({
      ...base,
      entries: [{ id: "e1", workDate: "2026-03-01", minutesWorked: h(33) }],
      invoices: [{ minutes: h(3), invoicedThrough: "2026-03-31" }],
    });

    expect(result).toMatchObject({ status: "empty", uninvoicedOvertimeMinutes: 0 });
  });

  it("splits a monthly customer's time into this month and what was saved from before", () => {
    const result = summarizeCustomer({
      ...base,
      banks: [
        { id: "jan", hours: 30, purchasedAt: "2027-01-01", month: "2027-01" },
        { id: "feb", hours: 30, purchasedAt: "2027-02-01", month: "2027-02" },
      ],
      // 16 h in January: 14 h are saved, and spent before February's hours.
      entries: [{ id: "e1", workDate: "2027-01-20", minutesWorked: h(16) }],
      currentMonth: "2027-02",
    });

    expect(result.monthly).toEqual({
      thisMonth: { hours: 30, remainingMinutes: h(30) },
      savedMinutes: h(14),
    });
    expect(result.remainingMinutes).toBe(h(44));
  });

  it("has no month split for a customer without monthly timbanks", () => {
    expect(summarizeCustomer({ ...base, currentMonth: "2027-02" }).monthly).toBeNull();
  });

  it("reports a customer whose invoices exceed their overtime as an error, not a crash", () => {
    const result = summarizeCustomer({
      ...base,
      invoices: [{ minutes: h(5), invoicedThrough: "2026-03-31" }],
    });

    expect(result).toMatchObject({ status: "error", name: "Acme AB" });
  });
});

describe("statusOf", () => {
  const settled = { hasBanks: true, uninvoicedOvertimeMinutes: 0, thresholdHours: 5 };

  it.each([
    [h(6), "ok"],
    [h(5, 1), "ok"],
    [h(5), "low"],
    [h(1), "low"],
    [1, "low"],
    [0, "empty"],
  ])("with %d minutes left and a threshold of 5 h it is %s", (remainingMinutes, expected) => {
    expect(statusOf({ ...settled, remainingMinutes })).toBe(expected);
  });

  it("is ok one minute above the threshold and low exactly on it", () => {
    expect(statusOf({ ...settled, remainingMinutes: h(5, 1) })).toBe("ok");
    expect(statusOf({ ...settled, remainingMinutes: h(5) })).toBe("low");
  });

  it("with a threshold of 0 is never low, only ok or empty", () => {
    expect(statusOf({ ...settled, thresholdHours: 0, remainingMinutes: 1 })).toBe("ok");
    expect(statusOf({ ...settled, thresholdHours: 0, remainingMinutes: 0 })).toBe("empty");
  });

  it("puts overtime before everything else", () => {
    expect(statusOf({ ...settled, remainingMinutes: 0, uninvoicedOvertimeMinutes: 1 })).toBe(
      "overtime",
    );
    expect(
      statusOf({
        hasBanks: false,
        remainingMinutes: 0,
        uninvoicedOvertimeMinutes: h(2),
        thresholdHours: 5,
      }),
    ).toBe("overtime");
  });

  it("calls a customer without banks and without overtime none", () => {
    expect(
      statusOf({
        hasBanks: false,
        remainingMinutes: 0,
        uninvoicedOvertimeMinutes: 0,
        thresholdHours: 5,
      }),
    ).toBe("none");
  });
});
