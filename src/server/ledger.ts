/**
 * The timbank rules. These decide what customers pay, so they are pure: no database, no clock,
 * no I/O. Callers pass everything in. Everything here is derived from the banks, the work entries
 * and the overtime invoices, so nothing is stored that could drift out of step.
 *
 * Money and time are whole numbers: SEK (ex moms) and minutes. Work is drawn from the banks to
 * the exact minute; banks are bought in whole hours. Dates are calendar dates as
 * `YYYY-MM-DD` strings and are compared as text, which keeps time zones out of it.
 */

import type { AlertKind } from "#/lib/alert-kinds.ts";

export type { AlertKind };

/** A calendar date, `YYYY-MM-DD`. Real-date validation (no 30 February) happens at the input boundary. */
export type CalendarDate = string;

export interface Bank {
  readonly id: string;
  /** Hours bought. */
  readonly hours: number;
  readonly purchasedAt: CalendarDate;
}

export interface WorkEntry {
  readonly id: string;
  readonly workDate: CalendarDate;
  /** The exact time worked. This is what is drawn from the banks, minute for minute. */
  readonly minutesWorked: number;
}

export interface OvertimeInvoice {
  /** The overtime minutes this invoice covers. */
  readonly minutes: number;
  /** Overtime on this date or earlier is covered by the invoice. */
  readonly invoicedThrough: CalendarDate;
}

export interface BankUsage {
  readonly bankId: string;
  /** Hours bought. */
  readonly hours: number;
  readonly usedMinutes: number;
  readonly remainingMinutes: number;
}

export interface EntryAllocation {
  readonly entryId: string;
  readonly fromBanks: readonly { readonly bankId: string; readonly minutes: number }[];
  readonly overtimeMinutes: number;
}

export interface Allocation {
  /** In the order the entries were allocated: by work date. */
  readonly entries: readonly EntryAllocation[];
  /** Oldest bank first. */
  readonly banks: readonly BankUsage[];
  readonly overtimeMinutes: number;
}

export interface Balance {
  readonly purchasedMinutes: number;
  readonly usedMinutes: number;
  readonly remainingMinutes: number;
  readonly overtimeMinutes: number;
  readonly invoicedOvertimeMinutes: number;
  readonly uninvoicedOvertimeMinutes: number;
  /** What the uninvoiced overtime costs, ex moms. */
  readonly uninvoicedOvertimeSek: number;
  readonly banks: readonly BankUsage[];
}

const CALENDAR_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function assertWholeNumber(value: number, label: string, minimum: number): void {
  if (!Number.isInteger(value) || value < minimum) {
    throw new RangeError(`${label} must be a whole number of at least ${minimum}, got ${value}`);
  }
}

function assertCalendarDate(value: string, label: string): void {
  if (!CALENDAR_DATE.test(value)) {
    throw new RangeError(`${label} must be a date like 2026-01-31, got "${value}"`);
  }
}

/** Dates in `YYYY-MM-DD` sort correctly as text. */
function compareDates(a: CalendarDate, b: CalendarDate): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/**
 * What overtime costs, in whole SEK ex moms: billed by the minute at the hourly rate, rounded to
 * the nearest krona (half up). 1 h 10 min at 1250 SEK/h is 1458 SEK. The database checks the same
 * sum on every invoice: `(minutes * rate + 30) / 60` in integer division.
 */
export function overtimeAmountSek(minutes: number, hourlyRateSek: number): number {
  assertWholeNumber(minutes, "Overtime minutes", 0);
  assertWholeNumber(hourlyRateSek, "Hourly rate", 0);
  return Math.floor((minutes * hourlyRateSek + 30) / 60);
}

/**
 * Spends the banks on the work, in order of work date. Each entry draws from the oldest bank that
 * was bought on or before its work date and still has hours, and can be split across banks. What
 * no bank can cover is overtime. A bank bought later never covers earlier overtime, so a new bank
 * always starts full for the work that comes after it.
 *
 * Banks bought on the same date, and entries on the same date, keep the order they are given in,
 * so pass them in the order they were created. The inputs are not changed.
 */
export function allocate(banks: readonly Bank[], entries: readonly WorkEntry[]): Allocation {
  for (const bank of banks) {
    assertWholeNumber(bank.hours, `Hours in bank ${bank.id}`, 1);
    assertCalendarDate(bank.purchasedAt, `Purchase date of bank ${bank.id}`);
  }
  for (const entry of entries) {
    assertWholeNumber(entry.minutesWorked, `Minutes worked in entry ${entry.id}`, 1);
    assertCalendarDate(entry.workDate, `Work date of entry ${entry.id}`);
  }

  const orderedEntries = [...entries].sort((a, b) => compareDates(a.workDate, b.workDate));
  const pools = [...banks]
    .sort((a, b) => compareDates(a.purchasedAt, b.purchasedAt))
    .map((bank) => ({ bank, remainingMinutes: bank.hours * 60 }));

  const entryAllocations: EntryAllocation[] = [];
  let overtimeMinutes = 0;

  for (const entry of orderedEntries) {
    const fromBanks: { bankId: string; minutes: number }[] = [];
    let uncoveredMinutes = entry.minutesWorked;

    for (const pool of pools) {
      if (uncoveredMinutes === 0) break;
      // Banks are in date order, so every bank after this one is bought later still.
      if (compareDates(pool.bank.purchasedAt, entry.workDate) > 0) break;
      if (pool.remainingMinutes === 0) continue;

      const drawnMinutes = Math.min(pool.remainingMinutes, uncoveredMinutes);
      pool.remainingMinutes -= drawnMinutes;
      uncoveredMinutes -= drawnMinutes;
      fromBanks.push({ bankId: pool.bank.id, minutes: drawnMinutes });
    }

    overtimeMinutes += uncoveredMinutes;
    entryAllocations.push({ entryId: entry.id, fromBanks, overtimeMinutes: uncoveredMinutes });
  }

  return {
    entries: entryAllocations,
    banks: pools.map(({ bank, remainingMinutes }) => ({
      bankId: bank.id,
      hours: bank.hours,
      usedMinutes: bank.hours * 60 - remainingMinutes,
      remainingMinutes,
    })),
    overtimeMinutes,
  };
}

/**
 * Where a customer stands: time left, overtime, and the overtime still to invoice, in SEK ex moms
 * at `hourlyRateSek` (see `overtimeAmountSek`).
 *
 * Throws if more overtime is invoiced than was worked. That means the data is wrong, and a wrong
 * figure on an invoice is worse than an error.
 */
export function balance(input: {
  readonly banks: readonly Bank[];
  readonly entries: readonly WorkEntry[];
  readonly invoices: readonly OvertimeInvoice[];
  readonly hourlyRateSek: number;
}): Balance {
  assertWholeNumber(input.hourlyRateSek, "Hourly rate", 0);
  for (const invoice of input.invoices) {
    assertWholeNumber(invoice.minutes, "Invoiced overtime minutes", 1);
    assertCalendarDate(invoice.invoicedThrough, "Invoiced-through date");
  }

  const allocation = allocate(input.banks, input.entries);

  const purchasedMinutes = allocation.banks.reduce((sum, usage) => sum + usage.hours * 60, 0);
  const usedMinutes = allocation.banks.reduce((sum, usage) => sum + usage.usedMinutes, 0);
  const invoicedOvertimeMinutes = input.invoices.reduce((sum, invoice) => sum + invoice.minutes, 0);
  const uninvoicedOvertimeMinutes = allocation.overtimeMinutes - invoicedOvertimeMinutes;

  if (uninvoicedOvertimeMinutes < 0) {
    throw new RangeError(
      `${invoicedOvertimeMinutes} overtime minutes are invoiced but only ${allocation.overtimeMinutes} were worked`,
    );
  }

  return {
    purchasedMinutes,
    usedMinutes,
    remainingMinutes: purchasedMinutes - usedMinutes,
    overtimeMinutes: allocation.overtimeMinutes,
    invoicedOvertimeMinutes,
    uninvoicedOvertimeMinutes,
    uninvoicedOvertimeSek: overtimeAmountSek(uninvoicedOvertimeMinutes, input.hourlyRateSek),
    banks: allocation.banks,
  };
}

/**
 * Which alerts a change to the time left should send, comparing the minutes left before and after.
 *
 * - "empty": the time ran out (reached 0, so any further work is overtime).
 * - "low": the time left fell to the threshold (whole hours) or below, but not to zero. When one entry goes
 *   straight from above the threshold to empty, only "empty" is sent.
 *
 * `alreadySent` holds the kinds already sent for the customer's current bank, so each is sent only
 * once. Callers key those by the newest bank: buying a new bank starts the counting again.
 */
export function alertsToSend(input: {
  readonly remainingMinutesBefore: number;
  readonly remainingMinutesAfter: number;
  readonly thresholdHours: number;
  readonly alreadySent: readonly AlertKind[];
}): AlertKind[] {
  const { remainingMinutesBefore: remainingBefore, remainingMinutesAfter: remainingAfter } = input;
  const { thresholdHours, alreadySent } = input;
  assertWholeNumber(remainingBefore, "Minutes left before", 0);
  assertWholeNumber(remainingAfter, "Minutes left after", 0);
  assertWholeNumber(thresholdHours, "Low-balance threshold", 0);
  const thresholdMinutes = thresholdHours * 60;

  const due: AlertKind[] = [];
  if (remainingBefore > 0 && remainingAfter === 0) {
    due.push("empty");
  } else if (
    remainingBefore > thresholdMinutes &&
    remainingAfter > 0 &&
    remainingAfter <= thresholdMinutes
  ) {
    due.push("low");
  }

  return due.filter((kind) => !alreadySent.includes(kind));
}

/** The latest date any overtime invoice covers, or null when nothing has been invoiced. */
export function latestInvoicedThrough(invoices: readonly OvertimeInvoice[]): CalendarDate | null {
  let latest: CalendarDate | null = null;
  for (const invoice of invoices) {
    assertCalendarDate(invoice.invoicedThrough, "Invoiced-through date");
    if (latest === null || compareDates(invoice.invoicedThrough, latest) > 0) {
      latest = invoice.invoicedThrough;
    }
  }
  return latest;
}

/**
 * True when work on this date can no longer be added, changed or deleted, because an invoice
 * already covers it. Check the old and the new date when an entry is moved.
 */
export function isLocked(workDate: CalendarDate, invoices: readonly OvertimeInvoice[]): boolean {
  assertCalendarDate(workDate, "Work date");
  const lockedThrough = latestInvoicedThrough(invoices);
  return lockedThrough !== null && compareDates(workDate, lockedThrough) <= 0;
}
