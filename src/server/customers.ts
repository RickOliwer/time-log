/**
 * Reading and changing customers and their timbanks. This talks to the database and is only ever
 * called from server functions that have already checked the caller is an admin (see
 * `customers.fn.ts`). The rules that decide what is allowed live in `timebank-rules.ts`.
 *
 * Note: the database driver can't run a transaction, so a rule is checked and then the change is
 * written in a separate step. With one admin that is fine. Two admins changing the same customer
 * in the same second could slip past a rule, and the database's own constraints are the backstop.
 */
import { asc, eq, isNull } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { customer, lowBalanceAlert, overtimeInvoice, timebank, timeEntry } from "#/db/schema.ts";
import type { z } from "zod";

import type { customerSchema, timebankSchema } from "#/lib/schemas/customer.ts";
import { summarizeCustomer, type CustomerSummary } from "./customer-summary.ts";
import {
  allocate,
  isLocked,
  latestInvoicedThrough,
  type Bank,
  type OvertimeInvoice,
  type WorkEntry,
} from "./ledger.ts";
import {
  checkAddBank,
  checkDeleteBank,
  checkEditBank,
  type CustomerLedger,
} from "./timebank-rules.ts";

type CustomerValues = z.output<typeof customerSchema>;
type TimebankValues = z.output<typeof timebankSchema>;

/** An expected refusal, shown to the admin as it is. Unexpected problems are thrown instead. */
export type Refused = { readonly ok: false; readonly message: string };
export type Done<T = object> = { readonly ok: true } & T;

export interface TimebankRow {
  readonly id: string;
  readonly hours: number;
  readonly priceSek: number;
  readonly purchasedAt: string;
  readonly note: string | null;
  readonly usedHours: number;
  readonly remainingHours: number;
  /** Bought in a period that has been invoiced, so it can no longer be changed. */
  readonly locked: boolean;
}

export interface TimeEntryRow {
  readonly id: string;
  readonly workDate: string;
  readonly minutesWorked: number;
  /** Every started hour, as the database enforces it. */
  readonly billedHours: number;
  readonly description: string;
  /** How many of the billed hours no timbank covered. */
  readonly overtimeHours: number;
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
  };
  readonly summary: CustomerSummary;
  /** Oldest first, the order the hours are used in. */
  readonly timebanks: readonly TimebankRow[];
  /** Newest work first. */
  readonly entries: readonly TimeEntryRow[];
  readonly invoicedThrough: string | null;
}

/** One customer's ledger input, or null if there is no such customer. */
export async function loadLedger(customerId: string) {
  const [row] = await db.select().from(customer).where(eq(customer.id, customerId));
  if (!row) return null;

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
      .select({ hours: overtimeInvoice.hours, invoicedThrough: overtimeInvoice.invoicedThrough })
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
      billedHours: entry.billedHours,
    })),
    invoices: invoiceRows satisfies OvertimeInvoice[],
    hourlyRateSek: row.hourlyRateSek,
  };
  return { customer: row, bankRows, entryRows, ledger };
}

/** Every active customer, with where they stand. Four queries however many customers there are. */
export async function listCustomerSummaries(): Promise<readonly CustomerSummary[]> {
  const [customers, banks, entries, invoices] = await Promise.all([
    db.select().from(customer).where(isNull(customer.archivedAt)).orderBy(asc(customer.name)),
    db.select().from(timebank),
    db
      .select({
        id: timeEntry.id,
        customerId: timeEntry.customerId,
        workDate: timeEntry.workDate,
        billedHours: timeEntry.billedHours,
      })
      .from(timeEntry),
    db
      .select({
        customerId: overtimeInvoice.customerId,
        hours: overtimeInvoice.hours,
        invoicedThrough: overtimeInvoice.invoicedThrough,
      })
      .from(overtimeInvoice),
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
      invoices: invoices.filter((invoice) => invoice.customerId === row.id),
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
    },
    summary: summarizeCustomer({
      id: row.id,
      name: row.name,
      orgNr: row.orgNr,
      lowBalanceThresholdHours: row.lowBalanceThresholdHours,
      ...ledger, // the banks, the work, the invoices and the hourly rate
    }),
    timebanks: bankRows.map((bank) => {
      const used = usage.find((entry) => entry.bankId === bank.id);
      return {
        id: bank.id,
        hours: bank.hours,
        priceSek: bank.priceSek,
        purchasedAt: bank.purchasedAt,
        note: bank.note,
        usedHours: used?.usedHours ?? 0,
        remainingHours: used?.remainingHours ?? bank.hours,
        locked: isLocked(bank.purchasedAt, ledger.invoices),
      };
    }),
    entries: entryRows
      .map((entry) => ({
        id: entry.id,
        workDate: entry.workDate,
        minutesWorked: entry.minutesWorked,
        billedHours: entry.billedHours,
        description: entry.description,
        overtimeHours:
          allocation.entries.find((allocated) => allocated.entryId === entry.id)?.overtimeHours ??
          0,
        locked: isLocked(entry.workDate, ledger.invoices),
      }))
      // Newest work first; the same date keeps the last logged on top.
      .reverse()
      .sort((a, b) => (a.workDate < b.workDate ? 1 : a.workDate > b.workDate ? -1 : 0)),
    invoicedThrough: latestInvoicedThrough(ledger.invoices),
  };
}

export async function createCustomer(
  values: CustomerValues,
): Promise<Done<{ customerId: string }>> {
  const [created] = await db.insert(customer).values(values).returning({ id: customer.id });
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

  await db.update(timebank).set(values).where(eq(timebank.id, timebankId));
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

  const check = checkDeleteBank(loaded.ledger, timebankId, { hasAlerts: alerts.length > 0 });
  if (!check.ok) return check;

  await db.delete(timebank).where(eq(timebank.id, timebankId));
  return { ok: true };
}
