/**
 * Invoicing overtime. Pure, like the ledger: callers pass in the banks, the work and the earlier
 * invoices, and get back what a new invoice would cover, or why it can't be made.
 *
 * An invoice covers the overtime worked up to and including a date (`invoicedThrough`). From then
 * on all work on or before that date is locked (see `isLocked` in the ledger), so what an invoice
 * covers can't change afterwards. Only overtime is invoiced: work a timbank covered was paid for
 * when the timbank was bought.
 */

import {
  allocate,
  overtimeAmountSek,
  latestInvoicedThrough,
  type Bank,
  type CalendarDate,
  type OvertimeInvoice,
  type WorkEntry,
} from "./ledger.ts";
import { staysConsistent } from "./timebank-rules.ts";

export interface DescribedWork extends WorkEntry {
  readonly description: string;
}

/** The part of one piece of work that no timbank covered. */
export interface OvertimeLine {
  readonly entryId: string;
  readonly workDate: CalendarDate;
  readonly description: string;
  readonly overtimeMinutes: number;
}

/** Every piece of work with overtime, in the order the hours were spent: by work date. */
export function overtimeLines(
  banks: readonly Bank[],
  entries: readonly DescribedWork[],
): OvertimeLine[] {
  const described = new Map(entries.map((entry) => [entry.id, entry]));

  return allocate(banks, entries).entries.flatMap((allocated) => {
    const entry = described.get(allocated.entryId);
    if (!entry || allocated.overtimeMinutes === 0) return [];
    return [
      {
        entryId: entry.id,
        workDate: entry.workDate,
        description: entry.description,
        overtimeMinutes: allocated.overtimeMinutes,
      },
    ];
  });
}

/** The overtime no invoice covers yet: everything after the latest invoiced-through date. */
export function uninvoicedLines(
  banks: readonly Bank[],
  entries: readonly DescribedWork[],
  invoices: readonly OvertimeInvoice[],
): OvertimeLine[] {
  const lockedThrough = latestInvoicedThrough(invoices);
  return overtimeLines(banks, entries).filter(
    (line) => lockedThrough === null || line.workDate > lockedThrough,
  );
}

/**
 * The overtime a recorded invoice covers: from the day after the invoice before it (or from the
 * start) up to its own date. Work in those periods is locked, so this gives the same answer later.
 */
export function linesCoveredBy(
  allLines: readonly OvertimeLine[],
  invoices: readonly OvertimeInvoice[],
  invoicedThrough: CalendarDate,
): OvertimeLine[] {
  const earlier = invoices
    .map((invoice) => invoice.invoicedThrough)
    .filter((date) => date < invoicedThrough)
    .sort()
    .at(-1);

  return allLines.filter(
    (line) =>
      line.workDate <= invoicedThrough && (earlier === undefined || line.workDate > earlier),
  );
}

export type InvoicePlan =
  | {
      readonly ok: true;
      readonly invoicedThrough: CalendarDate;
      /** The overtime minutes the invoice covers. */
      readonly minutes: number;
      readonly rateSek: number;
      /** The minutes at `rateSek`, rounded to whole SEK ex moms (see `overtimeAmountSek`). */
      readonly amountSek: number;
      readonly lines: readonly OvertimeLine[];
    }
  | { readonly ok: false; readonly message: string };

const CALENDAR_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function refuse(message: string): InvoicePlan {
  return { ok: false, message };
}

/**
 * What invoicing the overtime through a date would cover, at the customer's current rate. The rate
 * is stored on the invoice, so a later change of the customer's rate doesn't rewrite it.
 *
 * Refused when the date is not a date, is in the future (work not yet done can't be invoiced), is
 * not after the latest invoice, or has no overtime to invoice.
 */
export function planInvoice(input: {
  readonly banks: readonly Bank[];
  readonly entries: readonly DescribedWork[];
  readonly invoices: readonly OvertimeInvoice[];
  readonly hourlyRateSek: number;
  readonly through: CalendarDate;
  /** Today in Sweden. Passed in because the ledger never reads the clock. */
  readonly today: CalendarDate;
}): InvoicePlan {
  const { through, today } = input;
  if (!CALENDAR_DATE.test(through)) return refuse("Ange ett giltigt datum.");
  if (through > today) {
    return refuse("Du kan inte fakturera framåt i tiden. Välj ett datum till och med i dag.");
  }

  const lockedThrough = latestInvoicedThrough(input.invoices);
  if (lockedThrough !== null && through <= lockedThrough) {
    return refuse(
      `Övertiden är redan fakturerad till och med ${lockedThrough}. Välj ett senare datum.`,
    );
  }

  const lines = uninvoicedLines(input.banks, input.entries, input.invoices).filter(
    (line) => line.workDate <= through,
  );
  const minutes = lines.reduce((sum, line) => sum + line.overtimeMinutes, 0);
  if (minutes === 0) {
    return refuse("Det finns ingen övertid att fakturera till och med det datumet.");
  }

  const consistent = staysConsistent({
    banks: input.banks,
    entries: input.entries,
    invoices: [...input.invoices, { minutes, invoicedThrough: through }],
    hourlyRateSek: input.hourlyRateSek,
  });
  if (!consistent.ok) return refuse(consistent.message);

  return {
    ok: true,
    invoicedThrough: through,
    minutes,
    rateSek: input.hourlyRateSek,
    amountSek: overtimeAmountSek(minutes, input.hourlyRateSek),
    lines,
  };
}
