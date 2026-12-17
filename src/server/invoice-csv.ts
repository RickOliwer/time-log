import { formatDuration } from "#/lib/duration.ts";
import { toCsv } from "#/lib/csv.ts";
import type { OvertimeLine } from "./invoicing.ts";
import { overtimeAmountSek } from "./ledger.ts";

/**
 * The basis for an overtime invoice, one row per piece of work: date, description, the overtime
 * (as text and in whole minutes), the hourly rate and the amount, all SEK ex moms. The last row is
 * the total, which is what the invoice says (`overtimeAmountSek` of all the minutes).
 *
 * Overtime is billed by the minute and rounded to whole kronor. Rounding each row on its own could
 * make the rows add up to a krona more or less than the total, so each row's amount is the rounded
 * running total minus the one before it. The rows then always add up to the total.
 */
export function invoiceCsv(lines: readonly OvertimeLine[], rateSek: number): string {
  let minutesSoFar = 0;
  let amountSoFar = 0;
  const rows = lines.map((line) => {
    minutesSoFar += line.overtimeMinutes;
    const amountThroughHere = overtimeAmountSek(minutesSoFar, rateSek);
    const amount = amountThroughHere - amountSoFar;
    amountSoFar = amountThroughHere;
    return [
      line.workDate,
      // One line per row, whatever line breaks the description has.
      line.description.replace(/\s*[\r\n]+\s*/g, " "),
      formatDuration(line.overtimeMinutes),
      line.overtimeMinutes,
      rateSek,
      amount,
    ];
  });

  return toCsv([
    [
      "Datum",
      "Beskrivning",
      "Övertid",
      "Debiterade minuter",
      "Timpris (kr exkl. moms)",
      "Belopp (kr exkl. moms)",
    ],
    ...rows,
    [
      "Summa",
      "",
      formatDuration(minutesSoFar),
      minutesSoFar,
      "",
      overtimeAmountSek(minutesSoFar, rateSek),
    ],
  ]);
}
