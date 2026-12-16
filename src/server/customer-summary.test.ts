import { describe, expect, it } from "vite-plus/test";

import { statusOf, summarizeCustomer } from "./customer-summary.ts";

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
      purchasedHours: 30,
      remainingHours: 30,
      uninvoicedOvertimeHours: 0,
      uninvoicedOvertimeSek: 0,
    });
  });

  it("shows a customer without a bank as none", () => {
    expect(summarizeCustomer({ ...base, banks: [] })).toMatchObject({
      status: "none",
      purchasedHours: 0,
    });
  });

  it("counts hours left across banks and what was used", () => {
    const result = summarizeCustomer({
      ...base,
      banks: [
        { id: "b1", hours: 30, purchasedAt: "2026-01-01" },
        { id: "b2", hours: 10, purchasedAt: "2026-02-01" },
      ],
      entries: [{ id: "e1", workDate: "2026-03-01", billedHours: 12 }],
    });

    expect(result).toMatchObject({ purchasedHours: 40, remainingHours: 28, status: "ok" });
  });

  it("shows overtime with its price at the customer's rate, ex moms", () => {
    const result = summarizeCustomer({
      ...base,
      entries: [{ id: "e1", workDate: "2026-03-01", billedHours: 33 }],
    });

    expect(result).toMatchObject({
      status: "overtime",
      remainingHours: 0,
      uninvoicedOvertimeHours: 3,
      uninvoicedOvertimeSek: 3750,
    });
  });

  it("does not call it overtime once the overtime is invoiced", () => {
    const result = summarizeCustomer({
      ...base,
      entries: [{ id: "e1", workDate: "2026-03-01", billedHours: 33 }],
      invoices: [{ hours: 3, invoicedThrough: "2026-03-31" }],
    });

    expect(result).toMatchObject({ status: "empty", uninvoicedOvertimeHours: 0 });
  });

  it("reports a customer whose invoices exceed their overtime as an error, not a crash", () => {
    const result = summarizeCustomer({
      ...base,
      invoices: [{ hours: 5, invoicedThrough: "2026-03-31" }],
    });

    expect(result).toMatchObject({ status: "error", name: "Acme AB" });
  });
});

describe("statusOf", () => {
  const settled = { hasBanks: true, uninvoicedOvertimeHours: 0, thresholdHours: 5 };

  it.each([
    [6, "ok"],
    [5, "low"],
    [1, "low"],
    [0, "empty"],
  ])("with %d hours left and a threshold of 5 it is %s", (remainingHours, expected) => {
    expect(statusOf({ ...settled, remainingHours })).toBe(expected);
  });

  it("is ok at exactly one above the threshold and low exactly on it", () => {
    expect(statusOf({ ...settled, remainingHours: 6 })).toBe("ok");
    expect(statusOf({ ...settled, remainingHours: 5 })).toBe("low");
  });

  it("with a threshold of 0 is never low, only ok or empty", () => {
    expect(statusOf({ ...settled, thresholdHours: 0, remainingHours: 1 })).toBe("ok");
    expect(statusOf({ ...settled, thresholdHours: 0, remainingHours: 0 })).toBe("empty");
  });

  it("puts overtime before everything else", () => {
    expect(statusOf({ ...settled, remainingHours: 0, uninvoicedOvertimeHours: 2 })).toBe(
      "overtime",
    );
    expect(
      statusOf({
        hasBanks: false,
        remainingHours: 0,
        uninvoicedOvertimeHours: 2,
        thresholdHours: 5,
      }),
    ).toBe("overtime");
  });

  it("calls a customer without banks and without overtime none", () => {
    expect(
      statusOf({
        hasBanks: false,
        remainingHours: 0,
        uninvoicedOvertimeHours: 0,
        thresholdHours: 5,
      }),
    ).toBe("none");
  });
});
