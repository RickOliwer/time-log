import { describe, expect, it } from "vite-plus/test";

import type { Bank, OvertimeInvoice } from "./ledger.ts";
import {
  linesCoveredBy,
  overtimeLines,
  planInvoice,
  uninvoicedLines,
  type DescribedWork,
} from "./invoicing.ts";

const bank = (hours: number, purchasedAt: string, id = `b-${purchasedAt}`): Bank => ({
  id,
  hours,
  purchasedAt,
});
/** Work of whole hours; the ledger counts it in minutes. */
const work = (id: string, workDate: string, hours: number, description = id): DescribedWork => ({
  id,
  workDate,
  minutesWorked: hours * 60,
  description,
});

const BANKS = [bank(10, "2026-01-01")];

describe("overtimeLines", () => {
  it("is empty while the timbank covers all the work", () => {
    expect(overtimeLines(BANKS, [work("a", "2026-02-01", 10)])).toEqual([]);
  });

  it("gives the part above the timbank, with the date and the description", () => {
    expect(overtimeLines(BANKS, [work("a", "2026-02-01", 12, "Stor leverans")])).toEqual([
      { entryId: "a", workDate: "2026-02-01", description: "Stor leverans", overtimeMinutes: 120 },
    ]);
  });

  it("puts the overtime on the work that ran past the timbank, not on the work before it", () => {
    const lines = overtimeLines(BANKS, [work("a", "2026-02-01", 8), work("b", "2026-02-05", 5)]);

    expect(lines).toEqual([
      { entryId: "b", workDate: "2026-02-05", description: "b", overtimeMinutes: 180 },
    ]);
  });

  it("is in work-date order whatever order the work is given in", () => {
    const lines = overtimeLines(
      [bank(1, "2026-01-01")],
      [work("late", "2026-03-01", 2), work("early", "2026-02-01", 2)],
    );

    expect(lines.map((line) => [line.entryId, line.overtimeMinutes])).toEqual([
      ["early", 60],
      ["late", 120],
    ]);
  });

  it("counts work from before the timbank was bought as overtime in full", () => {
    const lines = overtimeLines([bank(10, "2026-03-01")], [work("a", "2026-02-01", 2)]);

    expect(lines.map((line) => line.overtimeMinutes)).toEqual([120]);
  });

  it("counts all the work as overtime when there is no timbank at all", () => {
    expect(
      overtimeLines([], [work("a", "2026-02-01", 3)]).map((line) => line.overtimeMinutes),
    ).toEqual([180]);
  });
});

describe("uninvoicedLines", () => {
  const entries = [
    work("a", "2026-01-10", 12),
    work("b", "2026-02-10", 2),
    work("c", "2026-02-20", 1),
  ];

  it("is all the overtime when nothing is invoiced", () => {
    expect(uninvoicedLines(BANKS, entries, []).map((line) => line.entryId)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("leaves out work on or before the latest invoiced-through date", () => {
    const invoices: OvertimeInvoice[] = [{ minutes: 120, invoicedThrough: "2026-02-10" }];

    expect(uninvoicedLines(BANKS, entries, invoices).map((line) => line.entryId)).toEqual(["c"]);
  });

  it("uses the latest of several invoices", () => {
    const invoices: OvertimeInvoice[] = [
      { minutes: 120, invoicedThrough: "2026-01-31" },
      { minutes: 120, invoicedThrough: "2026-02-10" },
    ];

    expect(uninvoicedLines(BANKS, entries, invoices).map((line) => line.entryId)).toEqual(["c"]);
  });
});

describe("linesCoveredBy", () => {
  const lines = overtimeLines(
    [bank(1, "2026-01-01")],
    [work("a", "2026-01-10", 2), work("b", "2026-02-10", 1), work("c", "2026-03-10", 1)],
  );
  const invoices: OvertimeInvoice[] = [
    { minutes: 60, invoicedThrough: "2026-01-31" },
    { minutes: 60, invoicedThrough: "2026-02-28" },
    { minutes: 60, invoicedThrough: "2026-03-31" },
  ];

  it("covers everything up to the date for the first invoice", () => {
    expect(linesCoveredBy(lines, invoices, "2026-01-31").map((line) => line.entryId)).toEqual([
      "a",
    ]);
  });

  it("covers only the period after the invoice before it", () => {
    expect(linesCoveredBy(lines, invoices, "2026-02-28").map((line) => line.entryId)).toEqual([
      "b",
    ]);
    expect(linesCoveredBy(lines, invoices, "2026-03-31").map((line) => line.entryId)).toEqual([
      "c",
    ]);
  });

  it("includes work on the invoiced-through date and excludes work on the day before the period", () => {
    const onTheDate = overtimeLines(
      [],
      [work("x", "2026-01-31", 1), work("y", "2026-02-01", 1), work("z", "2026-02-28", 1)],
    );

    expect(linesCoveredBy(onTheDate, invoices, "2026-02-28").map((line) => line.entryId)).toEqual([
      "y",
      "z",
    ]);
    expect(linesCoveredBy(onTheDate, invoices, "2026-01-31").map((line) => line.entryId)).toEqual([
      "x",
    ]);
  });

  it("together the invoices cover each line exactly once", () => {
    const covered = invoices.flatMap((invoice) =>
      linesCoveredBy(lines, invoices, invoice.invoicedThrough).map((line) => line.entryId),
    );

    expect(covered).toEqual(["a", "b", "c"]);
  });
});

describe("planInvoice", () => {
  const base = {
    banks: BANKS,
    entries: [work("a", "2026-02-01", 12, "Stor leverans"), work("b", "2026-02-20", 3, "Mer")],
    invoices: [] as OvertimeInvoice[],
    hourlyRateSek: 1250,
    today: "2026-03-01",
  };

  it("invoices all the overtime through a date, at the rate, ex moms", () => {
    const plan = planInvoice({ ...base, through: "2026-03-01" });

    expect(plan).toMatchObject({
      ok: true,
      invoicedThrough: "2026-03-01",
      minutes: 300,
      rateSek: 1250,
      amountSek: 6250,
    });
    expect(plan.ok && plan.lines.map((line) => line.entryId)).toEqual(["a", "b"]);
  });

  it("invoices overtime by the minute, rounded to whole kronor", () => {
    const plan = planInvoice({
      ...base,
      entries: [{ id: "a", workDate: "2026-02-01", minutesWorked: 11 * 60 + 10, description: "a" }],
      through: "2026-03-01",
    });

    // A 10 h bank and 11 h 10 min of work: 1 h 10 min overtime, 1458.33 kr.
    expect(plan).toMatchObject({ ok: true, minutes: 70, rateSek: 1250, amountSek: 1458 });
  });

  it("covers only the overtime up to the date when it is earlier", () => {
    const plan = planInvoice({ ...base, through: "2026-02-10" });

    expect(plan).toMatchObject({ ok: true, minutes: 120, amountSek: 2500 });
  });

  it("includes overtime worked exactly on the date, and not the day after", () => {
    expect(planInvoice({ ...base, through: "2026-02-01" })).toMatchObject({
      ok: true,
      minutes: 120,
    });
    expect(planInvoice({ ...base, through: "2026-01-31" })).toEqual({
      ok: false,
      message: "Det finns ingen övertid att fakturera till och med det datumet.",
    });
  });

  it("allows today, and refuses tomorrow", () => {
    expect(planInvoice({ ...base, through: "2026-03-01" }).ok).toBe(true);
    expect(planInvoice({ ...base, through: "2026-03-02" })).toEqual({
      ok: false,
      message: "Du kan inte fakturera framåt i tiden. Välj ett datum till och med i dag.",
    });
  });

  it.each(["", "2026-2-1", "2026-02-30x", "igår", "2026-13-01"])(
    "refuses %j as a date",
    (through) => {
      expect(planInvoice({ ...base, through })).toEqual({
        ok: false,
        message: "Ange ett giltigt datum.",
      });
    },
  );

  it("refuses a date that is not after the latest invoice, and names it", () => {
    const invoices: OvertimeInvoice[] = [{ minutes: 120, invoicedThrough: "2026-02-10" }];
    const message = "Övertiden är redan fakturerad till och med 2026-02-10. Välj ett senare datum.";

    expect(planInvoice({ ...base, invoices, through: "2026-02-10" })).toEqual({
      ok: false,
      message,
    });
    expect(planInvoice({ ...base, invoices, through: "2026-02-05" })).toEqual({
      ok: false,
      message,
    });
  });

  it("invoices only what is new after an earlier invoice", () => {
    const invoices: OvertimeInvoice[] = [{ minutes: 120, invoicedThrough: "2026-02-10" }];
    const plan = planInvoice({ ...base, invoices, through: "2026-03-01" });

    expect(plan).toMatchObject({ ok: true, minutes: 180, amountSek: 3750 });
    expect(plan.ok && plan.lines.map((line) => line.entryId)).toEqual(["b"]);
  });

  it("refuses when there is no overtime to invoice", () => {
    const plan = planInvoice({
      ...base,
      entries: [work("a", "2026-02-01", 4)],
      through: "2026-03-01",
    });

    expect(plan).toEqual({
      ok: false,
      message: "Det finns ingen övertid att fakturera till och med det datumet.",
    });
  });

  it("refuses data that doesn't add up, instead of making it worse", () => {
    // 5 overtime hours are already invoiced, but only 2 were worked.
    const plan = planInvoice({
      ...base,
      entries: [work("a", "2026-02-01", 12), work("b", "2026-02-20", 1)],
      invoices: [{ minutes: 300, invoicedThrough: "2026-02-10" }],
      through: "2026-03-01",
    });

    expect(plan.ok).toBe(false);
    expect(!plan.ok && plan.message).toContain("mer fakturerad övertid än arbetad övertid");
  });

  it("uses a rate of 0 without trouble", () => {
    expect(planInvoice({ ...base, hourlyRateSek: 0, through: "2026-03-01" })).toMatchObject({
      ok: true,
      minutes: 300,
      amountSek: 0,
    });
  });

  it("does not change what it is given", () => {
    const entries = [...base.entries];
    const invoices: OvertimeInvoice[] = [];
    planInvoice({ ...base, entries, invoices, through: "2026-03-01" });

    expect(entries).toEqual(base.entries);
    expect(invoices).toEqual([]);
  });

  it("after the invoice is made, a second one through the same date finds nothing new", () => {
    const first = planInvoice({ ...base, through: "2026-03-01" });
    if (!first.ok) throw new Error("expected an invoice");

    const second = planInvoice({
      ...base,
      invoices: [{ minutes: first.minutes, invoicedThrough: first.invoicedThrough }],
      through: "2026-03-01",
    });

    expect(second.ok).toBe(false);
  });
});
