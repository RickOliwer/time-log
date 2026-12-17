import { describe, expect, it } from "vite-plus/test";

import { invoiceCsv } from "./invoice-csv.ts";
import type { OvertimeLine } from "./invoicing.ts";

const line = (workDate: string, description: string, overtimeMinutes: number): OvertimeLine => ({
  entryId: `${workDate}-${description}`,
  workDate,
  description,
  overtimeMinutes,
});

const HEADER =
  "Datum;Beskrivning;Övertid;Debiterade minuter;Timpris (kr exkl. moms);Belopp (kr exkl. moms)";

/** The amount column of every row but the header. */
function amounts(csv: string): number[] {
  return csv
    .trim()
    .split("\r\n")
    .slice(1)
    .map((row) => Number(row.split(";").at(-1)));
}

describe("invoiceCsv", () => {
  it("has a header, a row per piece of work with the amount, and a total", () => {
    const csv = invoiceCsv(
      [line("2026-02-01", "Felsökning", 120), line("2026-02-20", "Möte", 180)],
      1250,
    );

    expect(csv).toBe(
      [
        HEADER,
        "2026-02-01;Felsökning;2 h;120;1250;2500",
        "2026-02-20;Möte;3 h;180;1250;3750",
        "Summa;;5 h;300;;6250",
        "",
      ].join("\r\n"),
    );
  });

  it("bills by the minute, rounded to whole kronor", () => {
    const csv = invoiceCsv([line("2026-02-01", "Felsökning", 70)], 1250);

    expect(csv).toContain("2026-02-01;Felsökning;1 h 10 min;70;1250;1458");
    expect(csv).toContain("Summa;;1 h 10 min;70;;1458");
  });

  it("makes the rows add up to the total, even when each row alone would round differently", () => {
    // 1 minute at 1250 SEK/h is 20.83 kr. Ten minutes are 208.33, so 208 kr in total, while ten
    // rows each rounded on their own would say 21 kr and add up to 210.
    const lines = Array.from({ length: 10 }, (_, i) => line(`2026-02-${10 + i}`, "Mejl", 1));
    const csv = invoiceCsv(lines, 1250);
    const [total, ...rows] = amounts(csv).reverse();

    expect(total).toBe(208);
    expect(rows.reduce((sum, amount) => sum + amount, 0)).toBe(208);
    expect(rows.every((amount) => amount === 20 || amount === 21)).toBe(true);
  });

  it("is a header and a zero total when there is nothing", () => {
    expect(invoiceCsv([], 1250)).toBe([HEADER, "Summa;;0 h;0;;0", ""].join("\r\n"));
  });

  it("keeps a description with a semicolon or a quote in one cell", () => {
    const csv = invoiceCsv([line("2026-02-01", 'Test; "klart"', 60)], 1000);

    expect(csv).toContain('2026-02-01;"Test; ""klart""";1 h;60;1000;1000');
  });

  it("puts a description with line breaks on one row", () => {
    const csv = invoiceCsv([line("2026-02-01", "Rad ett\n\n  rad två\r\nrad tre", 60)], 1000);

    expect(csv).toContain("2026-02-01;Rad ett rad två rad tre;1 h;60;1000;1000");
  });

  it("does not let a description be read as a formula", () => {
    const csv = invoiceCsv([line("2026-02-01", '=HYPERLINK("http://x")', 60)], 1000);

    expect(csv).toContain("'=HYPERLINK");
    expect(csv).not.toMatch(/;=HYPERLINK/);
  });

  it("the total equals the sum of the rows, at a rate of 0 too", () => {
    expect(invoiceCsv([line("2026-02-01", "a", 120)], 0)).toContain("Summa;;2 h;120;;0");
  });
});
