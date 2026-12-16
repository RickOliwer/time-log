import { toCsv } from "#/lib/csv.ts";
import type { OvertimeLine } from "./invoicing.ts";

/**
 * The basis for an overtime invoice, one row per piece of work: date, description, the overtime
 * hours billed, the hourly rate and the amount, all SEK ex moms. The last row is the total.
 */
export function invoiceCsv(lines: readonly OvertimeLine[], rateSek: number): string {
  const totalHours = lines.reduce((sum, line) => sum + line.overtimeHours, 0);

  return toCsv([
    [
      "Datum",
      "Beskrivning",
      "Debiterade timmar",
      "Timpris (kr exkl. moms)",
      "Belopp (kr exkl. moms)",
    ],
    ...lines.map((line) => [
      line.workDate,
      // One line per row, whatever line breaks the description has.
      line.description.replace(/\s*[\r\n]+\s*/g, " "),
      line.overtimeHours,
      rateSek,
      line.overtimeHours * rateSek,
    ]),
    ["Summa", "", totalHours, "", totalHours * rateSek],
  ]);
}
