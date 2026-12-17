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
  },
  summary: {
    id: "cust-secret-id",
    name: "Kund AB",
    orgNr: "556677-8899",
    status: "overtime",
    purchasedHours: 10,
    remainingHours: 0,
    uninvoicedOvertimeHours: 2,
    uninvoicedOvertimeSek: 2674,
  },
  timebanks: [
    {
      id: "b1",
      hours: 10,
      priceSek: 12000,
      purchasedAt: "2026-01-01",
      note: "intern anteckning om rabatt",
      usedHours: 10,
      remainingHours: 0,
      locked: true,
    },
  ],
  entries: [
    {
      id: "e1",
      workDate: "2026-02-01",
      minutesWorked: 190,
      billedHours: 4,
      description: "Felsökning",
      overtimeHours: 2,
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
      purchasedHours: 10,
      remainingHours: 0,
      uninvoicedOvertimeHours: 2,
      uninvoicedOvertimeSek: 2674,
      timebanks: [
        { id: "b1", purchasedAt: "2026-01-01", hours: 10, remainingHours: 0, priceSek: 12000 },
      ],
      entries: [
        {
          id: "e1",
          workDate: "2026-02-01",
          billedHours: 4,
          description: "Felsökning",
          overtimeHours: 2,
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
      // The real time worked: customers only see the billed hours.
      "minutesWorked",
      "190",
    ]) {
      expect(text, secret).not.toContain(secret);
    }
  });

  it("works for a customer with no timbank and no work", () => {
    const empty = toPortalView({
      ...detail,
      summary: { ...detail.summary, status: "none", purchasedHours: 0, uninvoicedOvertimeHours: 0 },
      timebanks: [],
      entries: [],
    });

    expect(empty.timebanks).toEqual([]);
    expect(empty.entries).toEqual([]);
    expect(empty.status).toBe("none");
  });
});
