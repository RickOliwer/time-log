/**
 * The monthly timbank: a customer who has a set number of hours each month, e.g. 30 h for
 * 30 000 kr. Each month gets a timbank of its own, dated the 1st. The ledger spends the oldest
 * timbank first, so hours not used one month are spent first the next month: they carry over.
 *
 * Pure, like the ledger: callers pass in today and what exists, and the database work is in
 * `customers.ts`.
 */
import { formatDuration } from "#/lib/duration.ts";
import {
  isLocked,
  latestInvoicedThrough,
  type CalendarDate,
  type OvertimeInvoice,
} from "./ledger.ts";
import type { RuleResult } from "./timebank-rules.ts";

/** A calendar month, `YYYY-MM`. */
export type Month = string;

/** From this many hours a month, the hours cost 20 % less than the hourly rate. */
export const DISCOUNT_FROM_HOURS = 30;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function assertMonth(value: string): void {
  if (!MONTH.test(value)) throw new RangeError(`A month must look like 2027-01, got "${value}"`);
}

/**
 * What the hours of a month cost, in whole SEK ex moms: 20 % off the hourly rate from
 * `DISCOUNT_FROM_HOURS` hours a month, the ordinary rate below that. A suggestion: the admin can
 * agree on another price.
 */
export function suggestedMonthlyPriceSek(hours: number, hourlyRateSek: number): number {
  const full = hours * hourlyRateSek;
  if (hours < DISCOUNT_FROM_HOURS) return full;
  // 80 % of the full price, rounded half up, in whole numbers.
  return Math.floor((full * 4 + 2) / 5);
}

/** How the price was worked out, for the form. */
export function priceRuleText(hours: number, hourlyRateSek: number): string {
  return hours >= DISCOUNT_FROM_HOURS
    ? `${DISCOUNT_FROM_HOURS} h eller mer i månaden: 20 % rabatt på timpriset (${hourlyRateSek} kr).`
    : `Under ${DISCOUNT_FROM_HOURS} h i månaden: ordinarie timpris (${hourlyRateSek} kr).`;
}

export function monthOf(date: CalendarDate): Month {
  return date.slice(0, 7);
}

export function firstDayOf(month: Month): CalendarDate {
  assertMonth(month);
  return `${month}-01`;
}

function nextMonth(month: Month): Month {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, "0")}`;
}

/** The months from `fromMonth` through the month of `today` that have no timbank yet, in order. */
export function monthsDue(
  fromMonth: Month,
  today: CalendarDate,
  existing: readonly Month[],
): Month[] {
  assertMonth(fromMonth);
  const lastMonth = monthOf(today);
  assertMonth(lastMonth);

  const due: Month[] = [];
  for (let month = fromMonth; month <= lastMonth; month = nextMonth(month)) {
    if (!existing.includes(month)) due.push(month);
  }
  return due;
}

/**
 * What is left, split the way a monthly customer thinks of it: this month's timbank, and the
 * hours saved from earlier timbanks (spent first). `thisMonth` is null when there is no timbank
 * for the month.
 */
export function monthSplit(
  banks: readonly {
    readonly month: Month | null;
    readonly hours: number;
    readonly remainingMinutes: number;
  }[],
  currentMonth: Month,
): {
  readonly thisMonth: { readonly hours: number; readonly remainingMinutes: number } | null;
  readonly savedMinutes: number;
} {
  const current = banks.find((bank) => bank.month === currentMonth);
  const total = banks.reduce((sum, bank) => sum + bank.remainingMinutes, 0);
  return {
    thisMonth: current
      ? { hours: current.hours, remainingMinutes: current.remainingMinutes }
      : null,
    savedMinutes: total - (current?.remainingMinutes ?? 0),
  };
}

/** `Denna månad: 12 h av 30 h · Sparat från tidigare månader: 14 h`, for the balance lines. */
export function monthSplitText(split: ReturnType<typeof monthSplit>): string | null {
  if (!split.thisMonth) return null;
  const month = `Denna månad: ${formatDuration(split.thisMonth.remainingMinutes)} av ${formatDuration(split.thisMonth.hours * 60)}`;
  return split.savedMinutes > 0
    ? `${month} · Sparat från tidigare månader: ${formatDuration(split.savedMinutes)}`
    : month;
}

/**
 * A monthly timbank can't start in a month whose 1st is in an invoiced period: its timbank would
 * cover overtime that has already been invoiced.
 */
export function checkMonthlyStart(
  fromMonth: Month,
  invoices: readonly OvertimeInvoice[],
): RuleResult {
  if (!isLocked(firstDayOf(fromMonth), invoices)) return { ok: true };
  return {
    ok: false,
    message: `Övertiden är redan fakturerad till och med ${latestInvoicedThrough(invoices)}. Välj en senare startmånad.`,
  };
}
