/**
 * Reading and changing customers and their timbanks. This talks to the database and is only ever
 * called from server functions that have already checked the caller is an admin (see
 * `customers.fn.ts`). The rules that decide what is allowed live in `timebank-rules.ts`.
 *
 * Note: the database driver can't run a transaction, so a rule is checked and then the change is
 * written in a separate step. With one admin that is fine. Two admins changing the same customer
 * in the same second could slip past a rule, and the database's own constraints are the backstop.
 */
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { customer, lowBalanceAlert, overtimeInvoice, timebank, timeEntry } from "#/db/schema.ts";
import type { z } from "zod";

import { todayInSweden } from "#/lib/dates.ts";
import type {
  customerSchema,
  monthlyTimebankSchema,
  timebankSchema,
} from "#/lib/schemas/customer.ts";
import { summarizeCustomer, type CustomerSummary } from "./customer-summary.ts";
import {
  allocate,
  isLocked,
  latestInvoicedThrough,
  type Bank,
  type OvertimeInvoice,
  type WorkEntry,
} from "./ledger.ts";
import { checkMonthlyStart, firstDayOf, monthOf, monthsDue } from "./monthly-timebank.ts";
import {
  checkAddBank,
  checkDeleteBank,
  checkEditBank,
  type CustomerLedger,
} from "./timebank-rules.ts";

type CustomerValues = z.output<typeof customerSchema>;
type TimebankValues = z.output<typeof timebankSchema>;
type MonthlyTimebankValues = z.output<typeof monthlyTimebankSchema>;

/** An expected refusal, shown to the admin as it is. Unexpected problems are thrown instead. */
export type Refused = { readonly ok: false; readonly message: string };
export type Done<T = object> = { readonly ok: true } & T;

export interface TimebankRow {
  readonly id: string;
  readonly hours: number;
  readonly priceSek: number;
  readonly purchasedAt: string;
  readonly note: string | null;
  /** The month (`YYYY-MM`) when the monthly timbank made it, otherwise null. */
  readonly month: string | null;
  readonly usedMinutes: number;
  readonly remainingMinutes: number;
  /** Bought in a period that has been invoiced, so it can no longer be changed. */
  readonly locked: boolean;
}

export interface TimeEntryRow {
  readonly id: string;
  readonly workDate: string;
  /** The exact time worked, which is also what is drawn from the timbanks. */
  readonly minutesWorked: number;
  readonly description: string;
  /** How many of the minutes no timbank covered. */
  readonly overtimeMinutes: number;
  /** Worked in a period that has been invoiced, so it can no longer be changed. */
  readonly locked: boolean;
}

export interface CustomerDetail {
  readonly customer: {
    readonly id: string;
    readonly name: string;
    readonly orgNr: string | null;
    readonly hourlyRateSek: number;
    readonly lowBalanceThresholdHours: number;
    /** Whether the contacts get the low-balance emails. */
    readonly alertContacts: boolean;
    /** The monthly timbank, or null when the customer has none. */
    readonly monthly: {
      readonly hours: number;
      readonly priceSek: number;
      readonly fromMonth: string;
    } | null;
  };
  readonly summary: CustomerSummary;
  /** Oldest first, the order the hours are used in. */
  readonly timebanks: readonly TimebankRow[];
  /** Newest work first. */
  readonly entries: readonly TimeEntryRow[];
  readonly invoicedThrough: string | null;
}

/**
 * The overtime minutes an invoice covers. Invoices from before overtime was billed by the minute
 * got their minutes from the migration; only one written by the old code in the moment it was
 * being replaced can still lack them, and it has whole hours instead. Goes away with the
 * `hours` column.
 */
export function invoiceMinutes(row: {
  readonly minutes: number | null;
  readonly hours: number | null;
}): number {
  if (row.minutes !== null) return row.minutes;
  if (row.hours !== null) return row.hours * 60;
  throw new Error("An overtime invoice has neither minutes nor hours");
}

type CustomerRow = typeof customer.$inferSelect;

/** The customer's monthly timbank, or null when there is none. */
function monthlyOf(row: CustomerRow): NonNullable<CustomerDetail["customer"]["monthly"]> | null {
  if (row.monthlyHours === null || row.monthlyPriceSek === null || row.monthlyFromMonth === null) {
    return null;
  }
  return {
    hours: row.monthlyHours,
    priceSek: row.monthlyPriceSek,
    fromMonth: row.monthlyFromMonth,
  };
}

/**
 * Makes the monthly timbanks that are due: one for every month from the start through this
 * month that has none. They are made when a customer is loaded, so there is no scheduled job. The
 * database allows one timbank per customer and month, so two requests at once can't make two. A
 * month whose 1st is already invoiced is skipped: its timbank would cover invoiced overtime (the
 * start month can't be set there, see `checkMonthlyStart`).
 */
async function makeDueMonthlyTimebanks(row: CustomerRow): Promise<void> {
  const monthly = monthlyOf(row);
  if (!monthly) return;

  const made = await db
    .select({ month: timebank.month })
    .from(timebank)
    .where(and(eq(timebank.customerId, row.id), isNotNull(timebank.month)));
  const due = monthsDue(
    monthly.fromMonth,
    todayInSweden(),
    made.flatMap((bank) => (bank.month ? [bank.month] : [])),
  );
  if (due.length === 0) return;

  const invoices = (
    await db
      .select({
        minutes: overtimeInvoice.minutes,
        hours: overtimeInvoice.hours,
        invoicedThrough: overtimeInvoice.invoicedThrough,
      })
      .from(overtimeInvoice)
      .where(eq(overtimeInvoice.customerId, row.id))
  ).map((invoice) => ({
    minutes: invoiceMinutes(invoice),
    invoicedThrough: invoice.invoicedThrough,
  }));
  const open = due.filter((month) => !isLocked(firstDayOf(month), invoices));
  if (open.length === 0) return;

  await db
    .insert(timebank)
    .values(
      open.map((month) => ({
        customerId: row.id,
        hours: monthly.hours,
        priceSek: monthly.priceSek,
        purchasedAt: firstDayOf(month),
        month,
      })),
    )
    .onConflictDoNothing();
}

/** One customer's ledger input, or null if there is no such customer. */
export async function loadLedger(customerId: string) {
  const [row] = await db.select().from(customer).where(eq(customer.id, customerId));
  if (!row) return null;
  await makeDueMonthlyTimebanks(row);

  const [bankRows, entryRows, invoiceRows] = await Promise.all([
    db
      .select()
      .from(timebank)
      .where(eq(timebank.customerId, customerId))
      .orderBy(asc(timebank.purchasedAt), asc(timebank.createdAt)),
    db
      .select()
      .from(timeEntry)
      .where(eq(timeEntry.customerId, customerId))
      // Created order, so work on the same date is spent in the order it was logged.
      .orderBy(asc(timeEntry.createdAt)),
    db
      .select({
        minutes: overtimeInvoice.minutes,
        hours: overtimeInvoice.hours,
        invoicedThrough: overtimeInvoice.invoicedThrough,
      })
      .from(overtimeInvoice)
      .where(eq(overtimeInvoice.customerId, customerId)),
  ]);

  const banks: Bank[] = bankRows.map((bank) => ({
    id: bank.id,
    hours: bank.hours,
    purchasedAt: bank.purchasedAt,
  }));
  const ledger: CustomerLedger = {
    banks,
    entries: entryRows.map((entry): WorkEntry => ({
      id: entry.id,
      workDate: entry.workDate,
      minutesWorked: entry.minutesWorked,
    })),
    invoices: invoiceRows.map((invoice): OvertimeInvoice => ({
      minutes: invoiceMinutes(invoice),
      invoicedThrough: invoice.invoicedThrough,
    })),
    hourlyRateSek: row.hourlyRateSek,
  };
  return { customer: row, bankRows, entryRows, ledger };
}

/** Every active customer, with where they stand. Four queries however many customers there are. */
/** One org's customers, with their balances. Nothing of another org's is read. */
export async function listCustomerSummaries(
  organizationId: string,
): Promise<readonly CustomerSummary[]> {
  const customers = await db
    .select()
    .from(customer)
    .where(and(eq(customer.organizationId, organizationId), isNull(customer.archivedAt)))
    .orderBy(asc(customer.name));
  if (customers.length === 0) return [];
  await Promise.all(customers.map(makeDueMonthlyTimebanks));

  const ids = customers.map((row) => row.id);
  const [banks, entries, invoices] = await Promise.all([
    db.select().from(timebank).where(inArray(timebank.customerId, ids)),
    db
      .select({
        id: timeEntry.id,
        customerId: timeEntry.customerId,
        workDate: timeEntry.workDate,
        minutesWorked: timeEntry.minutesWorked,
      })
      .from(timeEntry)
      .where(inArray(timeEntry.customerId, ids)),
    db
      .select({
        customerId: overtimeInvoice.customerId,
        minutes: overtimeInvoice.minutes,
        hours: overtimeInvoice.hours,
        invoicedThrough: overtimeInvoice.invoicedThrough,
      })
      .from(overtimeInvoice)
      .where(inArray(overtimeInvoice.customerId, ids)),
  ]);

  return customers.map((row) =>
    summarizeCustomer({
      id: row.id,
      name: row.name,
      orgNr: row.orgNr,
      hourlyRateSek: row.hourlyRateSek,
      lowBalanceThresholdHours: row.lowBalanceThresholdHours,
      banks: banks.filter((bank) => bank.customerId === row.id),
      entries: entries.filter((entry) => entry.customerId === row.id),
      currentMonth: monthOf(todayInSweden()),
      invoices: invoices
        .filter((invoice) => invoice.customerId === row.id)
        .map((invoice) => ({
          minutes: invoiceMinutes(invoice),
          invoicedThrough: invoice.invoicedThrough,
        })),
    }),
  );
}

export async function getCustomerDetail(customerId: string): Promise<CustomerDetail | null> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return null;

  const { customer: row, bankRows, entryRows, ledger } = loaded;
  const allocation = allocate(ledger.banks, ledger.entries);
  const usage = allocation.banks;

  return {
    customer: {
      id: row.id,
      name: row.name,
      orgNr: row.orgNr,
      hourlyRateSek: row.hourlyRateSek,
      lowBalanceThresholdHours: row.lowBalanceThresholdHours,
      alertContacts: row.alertContacts,
      monthly: monthlyOf(row),
    },
    summary: summarizeCustomer({
      id: row.id,
      name: row.name,
      orgNr: row.orgNr,
      lowBalanceThresholdHours: row.lowBalanceThresholdHours,
      ...ledger, // the work, the invoices and the hourly rate
      banks: bankRows,
      currentMonth: monthOf(todayInSweden()),
    }),
    timebanks: bankRows.map((bank) => {
      const used = usage.find((entry) => entry.bankId === bank.id);
      return {
        id: bank.id,
        hours: bank.hours,
        priceSek: bank.priceSek,
        purchasedAt: bank.purchasedAt,
        note: bank.note,
        month: bank.month,
        usedMinutes: used?.usedMinutes ?? 0,
        remainingMinutes: used?.remainingMinutes ?? bank.hours * 60,
        locked: isLocked(bank.purchasedAt, ledger.invoices),
      };
    }),
    entries: entryRows
      .map((entry) => ({
        id: entry.id,
        workDate: entry.workDate,
        minutesWorked: entry.minutesWorked,
        description: entry.description,
        overtimeMinutes:
          allocation.entries.find((allocated) => allocated.entryId === entry.id)?.overtimeMinutes ??
          0,
        locked: isLocked(entry.workDate, ledger.invoices),
      }))
      // Newest work first; the same date keeps the last logged on top.
      .reverse()
      .sort((a, b) => (a.workDate < b.workDate ? 1 : a.workDate > b.workDate ? -1 : 0)),
    invoicedThrough: latestInvoicedThrough(ledger.invoices),
  };
}

/** A new customer, in the org of the admin who adds it. */
export async function createCustomer(
  values: CustomerValues,
  organizationId: string,
): Promise<Done<{ customerId: string }>> {
  const [created] = await db
    .insert(customer)
    .values({ ...values, organizationId })
    .returning({ id: customer.id });
  if (!created) throw new Error("The customer was not created");
  return { ok: true, customerId: created.id };
}

export async function updateCustomer(
  customerId: string,
  values: CustomerValues,
): Promise<Done | Refused> {
  const updated = await db
    .update(customer)
    .set(values)
    .where(eq(customer.id, customerId))
    .returning({ id: customer.id });
  return updated.length > 0 ? { ok: true } : { ok: false, message: "Kunden finns inte." };
}

export async function addTimebank(
  customerId: string,
  values: TimebankValues,
): Promise<Done<{ timebankId: string }> | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  const check = checkAddBank(loaded.ledger, {
    id: "new",
    hours: values.hours,
    purchasedAt: values.purchasedAt,
  });
  if (!check.ok) return check;

  const [created] = await db
    .insert(timebank)
    .values({ customerId, ...values })
    .returning({ id: timebank.id });
  if (!created) throw new Error("The timbank was not created");
  return { ok: true, timebankId: created.id };
}

export async function updateTimebank(
  customerId: string,
  timebankId: string,
  values: TimebankValues,
): Promise<Done | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  // The bank must belong to this customer: the id alone is not enough.
  const check = checkEditBank(loaded.ledger, {
    id: timebankId,
    hours: values.hours,
    purchasedAt: values.purchasedAt,
  });
  if (!check.ok) return check;

  // The rule found the timbank among this customer's; the write says so too.
  await db
    .update(timebank)
    .set(values)
    .where(and(eq(timebank.id, timebankId), eq(timebank.customerId, customerId)));
  return { ok: true };
}

export async function deleteTimebank(
  customerId: string,
  timebankId: string,
): Promise<Done | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  const alerts = await db
    .select({ id: lowBalanceAlert.id })
    .from(lowBalanceAlert)
    .where(eq(lowBalanceAlert.timebankId, timebankId));

  const bank = loaded.bankRows.find((candidate) => candidate.id === timebankId);
  const fromMonth = monthlyOf(loaded.customer)?.fromMonth;
  const check = checkDeleteBank(loaded.ledger, timebankId, {
    hasAlerts: alerts.length > 0,
    // A month the monthly timbank covers would only be made again.
    monthlyActive: Boolean(bank?.month && fromMonth && bank.month >= fromMonth),
  });
  if (!check.ok) return check;

  await db
    .delete(timebank)
    .where(and(eq(timebank.id, timebankId), eq(timebank.customerId, customerId)));
  return { ok: true };
}

/**
 * Starts the monthly timbank, or changes it. The change applies to the months that have no
 * timbank yet; a month's timbank that exists keeps its hours and price (edit it to change it).
 */
export async function setMonthlyTimebank(
  customerId: string,
  values: MonthlyTimebankValues,
): Promise<Done | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  const check = checkMonthlyStart(values.fromMonth, loaded.ledger.invoices);
  if (!check.ok) return check;

  await db
    .update(customer)
    .set({
      monthlyHours: values.hours,
      monthlyPriceSek: values.priceSek,
      monthlyFromMonth: values.fromMonth,
    })
    .where(eq(customer.id, customerId));
  return { ok: true };
}

/** Stops the monthly timbank. The timbanks it has made stay, and so do their hours. */
export async function stopMonthlyTimebank(customerId: string): Promise<Done | Refused> {
  const updated = await db
    .update(customer)
    .set({ monthlyHours: null, monthlyPriceSek: null, monthlyFromMonth: null })
    .where(eq(customer.id, customerId))
    .returning({ id: customer.id });
  if (updated.length === 0) return { ok: false, message: "Kunden finns inte." };
  return { ok: true };
}
