import { describe, expect, it } from "vite-plus/test";

import {
  checkMonthlyStart,
  firstDayOf,
  monthOf,
  monthsDue,
  monthSplit,
  suggestedMonthlyPriceSek,
} from "./monthly-timebank.ts";

describe("suggestedMonthlyPriceSek", () => {
  it.each([
    // At least 30 h a month: 20 % off the hourly rate.
    [30, 1250, 30_000],
    [40, 1250, 40_000],
    // Fewer hours: the ordinary rate.
    [29, 1250, 36_250],
    [20, 1250, 25_000],
    [1, 1250, 1250],
    // Any rate, rounded to whole kronor.
    [30, 1333, 31_992],
    [30, 0, 0],
  ])("prices %i h a month at %i kr/h as %i kr", (hours, rate, price) => {
    expect(suggestedMonthlyPriceSek(hours, rate)).toBe(price);
  });
});

describe("months", () => {
  it("takes the month of a date and the first day of a month", () => {
    expect(monthOf("2027-03-17")).toBe("2027-03");
    expect(firstDayOf("2027-03")).toBe("2027-03-01");
  });
});

describe("monthsDue", () => {
  it("is the start month alone when that is this month", () => {
    expect(monthsDue("2027-01", "2027-01-01", [])).toEqual(["2027-01"]);
  });

  it("is every month from the start through this month, across a new year", () => {
    expect(monthsDue("2026-11", "2027-02-28", [])).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
  });

  it("leaves out months that already have their timbank", () => {
    expect(monthsDue("2026-11", "2027-02-01", ["2026-11", "2027-01"])).toEqual([
      "2026-12",
      "2027-02",
    ]);
  });

  it("is nothing before the start month, and never a month ahead", () => {
    expect(monthsDue("2027-05", "2027-04-30", [])).toEqual([]);
    expect(monthsDue("2027-04", "2027-04-30", ["2027-04"])).toEqual([]);
  });

  it.each(["2027-13", "2027-1", "27-01", ""])("rejects the month %j", (month) => {
    expect(() => monthsDue(month, "2027-01-01", [])).toThrow(RangeError);
  });
});

describe("monthSplit", () => {
  const banks = [
    { month: null, hours: 10, remainingMinutes: 4 * 60 },
    { month: "2027-01", hours: 30, remainingMinutes: 10 * 60 },
    { month: "2027-02", hours: 30, remainingMinutes: 30 * 60 },
  ];

  it("splits what is left into this month's timbank and what was saved from before", () => {
    expect(monthSplit(banks, "2027-02")).toEqual({
      thisMonth: { hours: 30, remainingMinutes: 30 * 60 },
      savedMinutes: 14 * 60,
    });
  });

  it("has no month of its own when this month's timbank is not there", () => {
    expect(monthSplit(banks, "2027-03")).toEqual({
      thisMonth: null,
      savedMinutes: 44 * 60,
    });
  });

  it("is nothing for a customer without timbanks", () => {
    expect(monthSplit([], "2027-02")).toEqual({ thisMonth: null, savedMinutes: 0 });
  });
});

describe("checkMonthlyStart", () => {
  const invoices = [{ minutes: 60, invoicedThrough: "2027-01-31" }];

  it("allows any start month when nothing is invoiced", () => {
    expect(checkMonthlyStart("2026-06", [])).toEqual({ ok: true });
  });

  it("refuses a start month whose first day is in an invoiced period, and names the date", () => {
    const result = checkMonthlyStart("2027-01", invoices);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain("till och med 2027-01-31");
  });

  it("allows the month after the invoiced period", () => {
    expect(checkMonthlyStart("2027-02", invoices)).toEqual({ ok: true });
  });

  it("refuses a month starting inside the invoiced period even when the period ends mid-month", () => {
    const midMonth = [{ minutes: 60, invoicedThrough: "2027-02-10" }];

    expect(checkMonthlyStart("2027-02", midMonth).ok).toBe(false);
    expect(checkMonthlyStart("2027-03", midMonth).ok).toBe(true);
  });
});
