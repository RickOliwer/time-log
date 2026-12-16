import { describe, expect, it } from "vite-plus/test";

import { invoiceCsv } from "./invoice-csv.ts";
import type { OvertimeLine } from "./invoicing.ts";

const line = (workDate: string, description: string, overtimeHours: number): OvertimeLine => ({
  entryId: `${workDate}-${description}`,
  workDate,
  description,
  overtimeHours,
});

const HEADER = "Datum;Beskrivning;Debiterade timmar;Timpris (kr exkl. moms);Belopp (kr exkl. moms)";

describe("invoiceCsv", () => {
  it("has a header, a row per piece of work with the amount, and a total", () => {
    const csv = invoiceCsv(
      [line("2026-02-01", "Felsökning", 2), line("2026-02-20", "Möte", 3)],
      1250,
    );

    expect(csv).toBe(
      [
        HEADER,
        "2026-02-01;Felsökning;2;1250;2500",
        "2026-02-20;Möte;3;1250;3750",
        "Summa;;5;;6250",
        "",
      ].join("\r\n"),
    );
  });

  it("is a header and a zero total when there is nothing", () => {
    expect(invoiceCsv([], 1250)).toBe([HEADER, "Summa;;0;;0", ""].join("\r\n"));
  });

  it("keeps a description with a semicolon or a quote in one cell", () => {
    const csv = invoiceCsv([line("2026-02-01", 'Test; "klart"', 1)], 1000);

    expect(csv).toContain('2026-02-01;"Test; ""klart""";1;1000;1000');
  });

  it("puts a description with line breaks on one row", () => {
    const csv = invoiceCsv([line("2026-02-01", "Rad ett\n\n  rad två\r\nrad tre", 1)], 1000);

    expect(csv).toContain("2026-02-01;Rad ett rad två rad tre;1;1000;1000");
  });

  it("does not let a description be read as a formula", () => {
    const csv = invoiceCsv([line("2026-02-01", '=HYPERLINK("http://x")', 1)], 1000);

    expect(csv).toContain("'=HYPERLINK");
    expect(csv).not.toMatch(/;=HYPERLINK/);
  });

  it("the total equals the sum of the rows, at a rate of 0 too", () => {
    expect(invoiceCsv([line("2026-02-01", "a", 2)], 0)).toContain("Summa;;2;;0");
  });
});
