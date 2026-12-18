import { describe, expect, it } from "vite-plus/test";

import {
  customerSchema,
  monthlyTimebankSchema,
  setMonthlyTimebankSchema,
  timebankSchema,
} from "./customer.ts";

const validCustomer = {
  name: "Acme AB",
  orgNr: "556677-8899",
  hourlyRateSek: "1250",
  lowBalanceThresholdHours: "5",
  alertContacts: false,
};
const validBank = {
  hours: "30",
  priceSek: "33750",
  purchasedAt: "2026-03-01",
  note: "Vårens bank",
};

function messages(result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}): string[] {
  // Numbers are grouped with a non-breaking space. Compare with a plain one.
  const found = result.success ? [] : (result.error?.issues.map((issue) => issue.message) ?? []);
  return found.map((message) => message.replace(/\s/g, " "));
}

describe("customerSchema", () => {
  it("keeps the alert switch as it is, and needs a real yes or no", () => {
    expect(customerSchema.parse({ ...validCustomer, alertContacts: true }).alertContacts).toBe(
      true,
    );
    expect(customerSchema.safeParse({ ...validCustomer, alertContacts: undefined }).success).toBe(
      false,
    );
    expect(customerSchema.safeParse({ ...validCustomer, alertContacts: "true" }).success).toBe(
      false,
    );
  });

  it("turns the typed text into numbers", () => {
    expect(customerSchema.parse(validCustomer)).toEqual({
      name: "Acme AB",
      orgNr: "556677-8899",
      hourlyRateSek: 1250,
      lowBalanceThresholdHours: 5,
      alertContacts: false,
    });
  });

  it("trims the name and stores a blank organisation number as nothing", () => {
    expect(
      customerSchema.parse({ ...validCustomer, name: "  Acme AB ", orgNr: "   " }),
    ).toMatchObject({
      name: "Acme AB",
      orgNr: null,
    });
  });

  it("accepts 0 as the hourly rate and as the threshold", () => {
    expect(
      customerSchema.safeParse({
        ...validCustomer,
        hourlyRateSek: "0",
        lowBalanceThresholdHours: "0",
      }).success,
    ).toBe(true);
  });

  it.each([
    [{ name: "" }, "Ange kundens namn"],
    [{ name: "   " }, "Ange kundens namn"],
    [{ name: "x".repeat(121) }, "Namnet får vara högst 120 tecken"],
    [{ orgNr: "1".repeat(21) }, "Organisationsnumret får vara högst 20 tecken"],
    [{ hourlyRateSek: "" }, "Ange timpris i kronor"],
    [{ hourlyRateSek: "-1" }, "Ange timpriset i hela kronor"],
    [{ hourlyRateSek: "12.5" }, "Ange timpriset i hela kronor"],
    [{ hourlyRateSek: "12,5" }, "Ange timpriset i hela kronor"],
    [{ hourlyRateSek: "abc" }, "Ange timpriset i hela kronor"],
    [{ hourlyRateSek: "100001" }, "Högst 100 000"],
    [{ lowBalanceThresholdHours: "" }, "Ange en gräns i timmar"],
    [{ lowBalanceThresholdHours: "1.5" }, "Ange gränsen i hela timmar"],
    [{ lowBalanceThresholdHours: "1001" }, "Högst 1 000"],
  ])("refuses %j with a Swedish message", (change, message) => {
    expect(messages(customerSchema.safeParse({ ...validCustomer, ...change }))).toContain(
      message.replace(/ /g, (s) => s),
    );
  });
});

describe("timebankSchema", () => {
  it("turns the typed text into numbers and keeps the date as text", () => {
    expect(timebankSchema.parse(validBank)).toEqual({
      hours: 30,
      priceSek: 33750,
      purchasedAt: "2026-03-01",
      note: "Vårens bank",
    });
  });

  it("stores a blank note as nothing, and accepts a free bank at price 0", () => {
    expect(timebankSchema.parse({ ...validBank, note: " ", priceSek: "0" })).toMatchObject({
      note: null,
      priceSek: 0,
    });
  });

  it.each([
    [{ hours: "" }, "Ange antal timmar"],
    [{ hours: "0" }, "Timbanken måste ha minst 1 timme"],
    [{ hours: "2.5" }, "Ange antal hela timmar"],
    [{ hours: "-5" }, "Ange antal hela timmar"],
    [{ priceSek: "" }, "Ange priset i kronor"],
    [{ priceSek: "1e3" }, "Ange priset i hela kronor"],
    [{ purchasedAt: "" }, "Ange ett giltigt datum"],
    [{ purchasedAt: "2026-02-30" }, "Ange ett giltigt datum"],
    [{ purchasedAt: "2026-13-01" }, "Ange ett giltigt datum"],
    [{ purchasedAt: "1 mars 2026" }, "Ange ett giltigt datum"],
    [{ note: "x".repeat(201) }, "Anteckningen får vara högst 200 tecken"],
  ])("refuses %j with a Swedish message", (change, message) => {
    expect(messages(timebankSchema.safeParse({ ...validBank, ...change }))).toContain(message);
  });
});

describe("monthlyTimebankSchema", () => {
  const valid = { hours: "30", priceSek: "30000", fromMonth: "2027-01" };

  it("turns the typed text into numbers and keeps the month", () => {
    expect(monthlyTimebankSchema.parse(valid)).toEqual({
      hours: 30,
      priceSek: 30_000,
      fromMonth: "2027-01",
    });
  });

  it.each([
    [{ hours: "0" }, "Minst 1 timme i månaden"],
    [{ hours: "" }, "Ange antal timmar i månaden"],
    [{ hours: "2,5" }, "Ange antal hela timmar"],
    [{ priceSek: "" }, "Ange priset per månad i kronor"],
    [{ fromMonth: "2027-13" }, "Ange en giltig startmånad"],
    [{ fromMonth: "januari" }, "Ange en giltig startmånad"],
  ])("refuses %j with a Swedish message", (change, message) => {
    const result = monthlyTimebankSchema.safeParse({ ...valid, ...change });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });

  it("needs a customer on the server", () => {
    expect(setMonthlyTimebankSchema.safeParse({ ...valid, customerId: "" }).success).toBe(false);
    expect(setMonthlyTimebankSchema.safeParse({ ...valid, customerId: "c1" }).success).toBe(true);
  });
});
