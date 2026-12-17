/**
 * Invoicing overtime. Talks to the database and is only called from server functions (and the CSV
 * route) that have already checked the caller is an admin. What an invoice covers is decided by
 * `invoicing.ts`, which is pure.
 *
 * Note: like the rest of the admin code, the rule is checked and then the row is written in a
 * separate step, because the driver can't run a transaction. Two admins invoicing the same
 * customer in the same second could both pass the check. With one admin that can't happen.
 */
import { asc, eq } from "drizzle-orm";
import type { z } from "zod";

import { db } from "#/db/index.ts";
import { overtimeInvoice } from "#/db/schema.ts";
import { todayInSweden } from "#/lib/dates.ts";
import type { invoiceSchema } from "#/lib/schemas/invoice.ts";
import { invoiceMinutes, loadLedger, type Done, type Refused } from "./customers.ts";
import { invoiceCsv } from "./invoice-csv.ts";
import {
  linesCoveredBy,
  overtimeLines,
  planInvoice,
  type DescribedWork,
  type InvoicePlan,
} from "./invoicing.ts";

type InvoiceValues = z.output<typeof invoiceSchema>;

export interface InvoiceRow {
  readonly id: string;
  /** Overtime worked on this date or earlier, and not covered by an earlier invoice, is covered. */
  readonly invoicedThrough: string;
  /** The overtime minutes invoiced. */
  readonly minutes: number;
  readonly rateSek: number;
  /** SEK ex moms. */
  readonly amountSek: number;
  readonly invoiceRef: string | null;
  /** The day the invoice was recorded, in Swedish time. */
  readonly recordedOn: string;
}

/** Newest first. */
export async function listInvoices(customerId: string): Promise<readonly InvoiceRow[]> {
  const rows = await db
    .select()
    .from(overtimeInvoice)
    .where(eq(overtimeInvoice.customerId, customerId))
    .orderBy(asc(overtimeInvoice.invoicedThrough), asc(overtimeInvoice.createdAt));

  return rows
    .map((row) => ({
      id: row.id,
      invoicedThrough: row.invoicedThrough,
      minutes: invoiceMinutes(row),
      rateSek: row.rateSek,
      amountSek: row.amountSek,
      invoiceRef: row.invoiceRef,
      recordedOn: todayInSweden(row.createdAt),
    }))
    .reverse();
}

function describedWork(
  entryRows: readonly {
    id: string;
    workDate: string;
    minutesWorked: number;
    description: string;
  }[],
): DescribedWork[] {
  return entryRows.map((entry) => ({
    id: entry.id,
    workDate: entry.workDate,
    minutesWorked: entry.minutesWorked,
    description: entry.description,
  }));
}

/** What invoicing the overtime through a date would cover. Nothing is written. */
export async function previewInvoice(
  customerId: string,
  through: string,
): Promise<InvoicePlan | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  return planInvoice({
    banks: loaded.ledger.banks,
    entries: describedWork(loaded.entryRows),
    invoices: loaded.ledger.invoices,
    hourlyRateSek: loaded.ledger.hourlyRateSek,
    through,
    today: todayInSweden(),
  });
}

/** Records the invoice. From then on the work it covers is locked. */
export async function createInvoice(
  customerId: string,
  values: InvoiceValues,
): Promise<Done<{ invoiceId: string }> | Refused> {
  const plan = await previewInvoice(customerId, values.through);
  if (!plan.ok) return plan;

  const [created] = await db
    .insert(overtimeInvoice)
    .values({
      customerId,
      minutes: plan.minutes,
      rateSek: plan.rateSek,
      amountSek: plan.amountSek,
      invoiceRef: values.invoiceRef,
      invoicedThrough: plan.invoicedThrough,
    })
    .returning({ id: overtimeInvoice.id });
  if (!created) throw new Error("The invoice was not created");
  return { ok: true, invoiceId: created.id };
}

/**
 * The basis for one recorded invoice as CSV, or null if the customer has no such invoice. The
 * invoice id must belong to the customer, so one customer's invoice can't be fetched through
 * another's. Throws if the work no longer adds up to the invoiced minutes: a wrong figure handed
 * on is worse than an error.
 */
export async function invoiceCsvFor(
  customerId: string,
  invoiceId: string,
): Promise<{ filename: string; csv: string } | null> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return null;

  const [invoice] = await db
    .select()
    .from(overtimeInvoice)
    .where(eq(overtimeInvoice.id, invoiceId));
  if (!invoice || invoice.customerId !== customerId) return null;

  const lines = linesCoveredBy(
    overtimeLines(loaded.ledger.banks, describedWork(loaded.entryRows)),
    loaded.ledger.invoices,
    invoice.invoicedThrough,
  );
  const minutes = lines.reduce((sum, line) => sum + line.overtimeMinutes, 0);
  const invoicedMinutes = invoiceMinutes(invoice);
  if (minutes !== invoicedMinutes) {
    throw new Error(
      `Invoice ${invoice.id} covers ${invoicedMinutes} minutes but the work shows ${minutes}`,
    );
  }

  return {
    filename: `overtid-${invoice.invoicedThrough}.csv`,
    csv: invoiceCsv(lines, invoice.rateSek),
  };
}
