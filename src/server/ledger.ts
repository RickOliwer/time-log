/**
 * The timbank rules. These decide what customers pay, so they are pure: no database, no clock,
 * no I/O. Callers pass everything in. Everything here is derived from the banks, the work entries
 * and the overtime invoices, so nothing is stored that could drift out of step.
 *
 * Money and time are whole numbers: hours and SEK (ex moms). Dates are calendar dates as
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
  /** Whole hours billed: every started hour counts. See `billedHoursFor`. */
  readonly billedHours: number;
}

export interface OvertimeInvoice {
  /** Whole overtime hours this invoice covers. */
  readonly hours: number;
  /** Overtime on this date or earlier is covered by the invoice. */
  readonly invoicedThrough: CalendarDate;
}

export interface BankUsage {
  readonly bankId: string;
  readonly hours: number;
  readonly usedHours: number;
  readonly remainingHours: number;
}

export interface EntryAllocation {
  readonly entryId: string;
  readonly fromBanks: readonly { readonly bankId: string; readonly hours: number }[];
  readonly overtimeHours: number;
}

export interface Allocation {
  /** In the order the entries were allocated: by work date. */
  readonly entries: readonly EntryAllocation[];
  /** Oldest bank first. */
  readonly banks: readonly BankUsage[];
  readonly overtimeHours: number;
}

export interface Balance {
  readonly purchasedHours: number;
  readonly usedHours: number;
  readonly remainingHours: number;
  readonly overtimeHours: number;
  readonly invoicedOvertimeHours: number;
  readonly uninvoicedOvertimeHours: number;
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
 * Every started hour is billed: 60 minutes is 1 hour, 61 minutes is 2, 3 h 10 min is 4.
 * Zero, negative and fractional minutes are rejected.
 */
export function billedHoursFor(minutesWorked: number): number {
  assertWholeNumber(minutesWorked, "Minutes worked", 1);
  return Math.floor((minutesWorked + 59) / 60);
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
    assertWholeNumber(entry.billedHours, `Billed hours of entry ${entry.id}`, 1);
    assertCalendarDate(entry.workDate, `Work date of entry ${entry.id}`);
  }

  const orderedEntries = [...entries].sort((a, b) => compareDates(a.workDate, b.workDate));
  const pools = [...banks]
    .sort((a, b) => compareDates(a.purchasedAt, b.purchasedAt))
    .map((bank) => ({ bank, remainingHours: bank.hours }));

  const entryAllocations: EntryAllocation[] = [];
  let overtimeHours = 0;

  for (const entry of orderedEntries) {
    const fromBanks: { bankId: string; hours: number }[] = [];
    let uncoveredHours = entry.billedHours;

    for (const pool of pools) {
      if (uncoveredHours === 0) break;
      // Banks are in date order, so every bank after this one is bought later still.
      if (compareDates(pool.bank.purchasedAt, entry.workDate) > 0) break;
      if (pool.remainingHours === 0) continue;

      const drawnHours = Math.min(pool.remainingHours, uncoveredHours);
      pool.remainingHours -= drawnHours;
      uncoveredHours -= drawnHours;
      fromBanks.push({ bankId: pool.bank.id, hours: drawnHours });
    }

    overtimeHours += uncoveredHours;
    entryAllocations.push({ entryId: entry.id, fromBanks, overtimeHours: uncoveredHours });
  }

  return {
    entries: entryAllocations,
    banks: pools.map(({ bank, remainingHours }) => ({
      bankId: bank.id,
      hours: bank.hours,
      usedHours: bank.hours - remainingHours,
      remainingHours,
    })),
    overtimeHours,
  };
}

/**
 * Where a customer stands: hours left, overtime, and the overtime still to invoice, in SEK ex moms
 * at `hourlyRateSek`.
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
    assertWholeNumber(invoice.hours, "Invoiced overtime hours", 1);
    assertCalendarDate(invoice.invoicedThrough, "Invoiced-through date");
  }

  const allocation = allocate(input.banks, input.entries);

  const purchasedHours = allocation.banks.reduce((sum, usage) => sum + usage.hours, 0);
  const usedHours = allocation.banks.reduce((sum, usage) => sum + usage.usedHours, 0);
  const invoicedOvertimeHours = input.invoices.reduce((sum, invoice) => sum + invoice.hours, 0);
  const uninvoicedOvertimeHours = allocation.overtimeHours - invoicedOvertimeHours;

  if (uninvoicedOvertimeHours < 0) {
    throw new RangeError(
      `${invoicedOvertimeHours} overtime hours are invoiced but only ${allocation.overtimeHours} were worked`,
    );
  }

  return {
    purchasedHours,
    usedHours,
    remainingHours: purchasedHours - usedHours,
    overtimeHours: allocation.overtimeHours,
    invoicedOvertimeHours,
    uninvoicedOvertimeHours,
    uninvoicedOvertimeSek: uninvoicedOvertimeHours * input.hourlyRateSek,
    banks: allocation.banks,
  };
}

/**
 * Which alerts a change to the hours left should send, comparing the hours left before and after.
 *
 * - "empty": the hours ran out (reached 0, so any further work is overtime).
 * - "low": the hours left fell to the threshold or below, but not to zero. When one entry goes
 *   straight from above the threshold to empty, only "empty" is sent.
 *
 * `alreadySent` holds the kinds already sent for the customer's current bank, so each is sent only
 * once. Callers key those by the newest bank: buying a new bank starts the counting again.
 */
export function alertsToSend(input: {
  readonly remainingBefore: number;
  readonly remainingAfter: number;
  readonly thresholdHours: number;
  readonly alreadySent: readonly AlertKind[];
}): AlertKind[] {
  const { remainingBefore, remainingAfter, thresholdHours, alreadySent } = input;
  assertWholeNumber(remainingBefore, "Hours left before", 0);
  assertWholeNumber(remainingAfter, "Hours left after", 0);
  assertWholeNumber(thresholdHours, "Low-balance threshold", 0);

  const due: AlertKind[] = [];
  if (remainingBefore > 0 && remainingAfter === 0) {
    due.push("empty");
  } else if (
    remainingBefore > thresholdHours &&
    remainingAfter > 0 &&
    remainingAfter <= thresholdHours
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
