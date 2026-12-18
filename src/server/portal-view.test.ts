import { describe, expect, it } from "vite-plus/test";

import type { CustomerDetail } from "./customers.ts";
import { toPortalView } from "./portal-view.ts";

const detail: CustomerDetail = {
  customer: {
    id: "cust-secret-id",
    name: "Kund AB",
    orgNr: "556677-8899",
    hourlyRateSek: 1337,
    lowBalanceThresholdHours: 7,
    alertContacts: true,
    monthly: { hours: 10, priceSek: 29_999, fromMonth: "2025-07" },
  },
  summary: {
    id: "cust-secret-id",
    name: "Kund AB",
    orgNr: "556677-8899",
    status: "overtime",
    purchasedMinutes: 600,
    remainingMinutes: 0,
    uninvoicedOvertimeMinutes: 70,
    uninvoicedOvertimeSek: 1560,
    monthly: { thisMonth: { hours: 10, remainingMinutes: 0 }, savedMinutes: 0 },
  },
  timebanks: [
    {
      id: "b1",
      hours: 10,
      priceSek: 12000,
      purchasedAt: "2026-01-01",
      note: "intern anteckning om rabatt",
      month: "2026-01",
      usedMinutes: 600,
      remainingMinutes: 0,
      locked: true,
    },
  ],
  entries: [
    {
      id: "e1",
      workDate: "2026-02-01",
      minutesWorked: 190,
      description: "Felsökning",
      overtimeMinutes: 70,
      locked: true,
    },
  ],
  invoicedThrough: "2026-01-31",
};

describe("toPortalView", () => {
  it("carries what the portal shows", () => {
    expect(toPortalView(detail)).toEqual({
      company: "Kund AB",
      status: "overtime",
      purchasedMinutes: 600,
      remainingMinutes: 0,
      uninvoicedOvertimeMinutes: 70,
      uninvoicedOvertimeSek: 1560,
      monthly: { thisMonth: { hours: 10, remainingMinutes: 0 }, savedMinutes: 0 },
      timebanks: [
        { id: "b1", purchasedAt: "2026-01-01", hours: 10, remainingMinutes: 0, priceSek: 12000 },
      ],
      entries: [
        {
          id: "e1",
          workDate: "2026-02-01",
          // The exact time worked is what is drawn from the timbank, so the customer sees it.
          minutesWorked: 190,
          description: "Felsökning",
          overtimeMinutes: 70,
        },
      ],
    });
  });

  it("leaves out everything that is for the admin only", () => {
    const text = JSON.stringify(toPortalView(detail));

    for (const secret of [
      "cust-secret-id",
      "556677-8899",
      "1337",
      "intern anteckning",
      "locked",
      "invoicedThrough",
      "alertContacts",
      "usedMinutes",
      // The terms of the monthly timbank are for the admin.
      "29999",
      "2025-07",
      "fromMonth",
    ]) {
      expect(text, secret).not.toContain(secret);
    }
  });

  it("works for a customer with no timbank and no work", () => {
    const empty = toPortalView({
      ...detail,
      summary: {
        ...detail.summary,
        status: "none",
        purchasedMinutes: 0,
        uninvoicedOvertimeMinutes: 0,
      },
      timebanks: [],
      entries: [],
    });

    expect(empty.timebanks).toEqual([]);
    expect(empty.entries).toEqual([]);
    expect(empty.status).toBe("none");
  });
});
