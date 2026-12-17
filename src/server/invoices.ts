/**
 * Invoicing overtime. Talks to the database and is only called from server functions (and the CSV
 * route) that have already checked the caller is an admin. What an invoice covers is decided by
 * `invoicing.ts`, which is pure.
 *
 * Note: like the rest of the admin code, the rule is checked and then the row is written in a
 * separate step, because the driver can't run a transaction. Two admins invoicing the same
 * customer in the same second could both pass the check. With one admin that can't happen.
 */
import { and, asc, eq } from "drizzle-orm";
import type { z } from "zod";

import { db } from "#/db/index.ts";
import { overtimeInvoice } from "#/db/schema.ts";
import { todayInSweden } from "#/lib/dates.ts";
import type { invoiceRefSchema, invoiceSchema } from "#/lib/schemas/invoice.ts";
import { invoiceMinutes, loadLedger, type Done, type Refused } from "./customers.ts";
import { sendEmail } from "./email.ts";
import { invoiceEmail } from "./env.ts";
import { basisProblem, invoiceBasisEmail, type InvoiceBasis } from "./invoice-basis.ts";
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
  /** The day the invoice basis was last emailed, in Swedish time, or null if never. */
  readonly basisSentOn: string | null;
}

function toInvoiceRow(row: typeof overtimeInvoice.$inferSelect): InvoiceRow {
  return {
    id: row.id,
    invoicedThrough: row.invoicedThrough,
    minutes: invoiceMinutes(row),
    rateSek: row.rateSek,
    amountSek: row.amountSek,
    invoiceRef: row.invoiceRef,
    recordedOn: todayInSweden(row.createdAt),
    basisSentOn: row.basisSentAt ? todayInSweden(row.basisSentAt) : null,
  };
}

/** Newest first. */
export async function listInvoices(customerId: string): Promise<readonly InvoiceRow[]> {
  const rows = await db
    .select()
    .from(overtimeInvoice)
    .where(eq(overtimeInvoice.customerId, customerId))
    .orderBy(asc(overtimeInvoice.invoicedThrough), asc(overtimeInvoice.createdAt));

  return rows.map(toInvoiceRow).reverse();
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

type InvoiceRefValues = z.output<typeof invoiceRefSchema>;

/** One recorded invoice and everything its basis (fakturaunderlag) needs. */
export interface LoadedInvoiceBasis {
  readonly invoice: InvoiceRow;
  readonly basis: InvoiceBasis;
  /** The CSV of the same lines, for download and as the email's attachment. */
  readonly csv: { readonly filename: string; readonly content: string };
  /** Why it can't be emailed yet, or null when it can. */
  readonly problem: string | null;
  /** Where it is emailed. */
  readonly sendTo: string;
}

/**
 * The basis for one recorded invoice, or null if the customer has no such invoice. The invoice id
 * must belong to the customer, so one customer's invoice can't be fetched through another's.
 * Throws if the work no longer adds up to the invoiced minutes: a wrong figure handed on is worse
 * than an error.
 */
export async function loadInvoiceBasis(
  customerId: string,
  invoiceId: string,
): Promise<LoadedInvoiceBasis | null> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return null;

  const [invoice] = await db
    .select()
    .from(overtimeInvoice)
    .where(and(eq(overtimeInvoice.id, invoiceId), eq(overtimeInvoice.customerId, customerId)));
  if (!invoice) return null;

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

  const basis: InvoiceBasis = {
    company: loaded.customer.name,
    orgNr: loaded.customer.orgNr,
    invoicedThrough: invoice.invoicedThrough,
    invoiceRef: invoice.invoiceRef,
    rateSek: invoice.rateSek,
    minutes: invoicedMinutes,
    amountSek: invoice.amountSek,
    lines,
  };
  return {
    invoice: toInvoiceRow(invoice),
    basis,
    csv: {
      filename: `overtid-${invoice.invoicedThrough}.csv`,
      content: invoiceCsv(lines, invoice.rateSek),
    },
    problem: basisProblem(basis),
    sendTo: invoiceEmail(),
  };
}

/** The basis for one recorded invoice as CSV, or null if the customer has no such invoice. */
export async function invoiceCsvFor(
  customerId: string,
  invoiceId: string,
): Promise<{ filename: string; csv: string } | null> {
  const loaded = await loadInvoiceBasis(customerId, invoiceId);
  return loaded && { filename: loaded.csv.filename, csv: loaded.csv.content };
}

/**
 * Emails the invoice basis to the invoicing address, with the CSV attached, and notes when. It is
 * sent while the admin waits, so a failure is shown instead of lost; the time is only written
 * once SendGrid has taken the email.
 */
export async function sendInvoiceBasis(
  customerId: string,
  invoiceId: string,
): Promise<Done<{ sentTo: string }> | Refused> {
  const loaded = await loadInvoiceBasis(customerId, invoiceId);
  if (!loaded) return { ok: false, message: "Fakturan finns inte." };
  if (loaded.problem) return { ok: false, message: loaded.problem };

  try {
    await sendEmail(loaded.sendTo, invoiceBasisEmail(loaded.basis), [
      { filename: loaded.csv.filename, type: "text/csv", content: `\uFEFF${loaded.csv.content}` },
    ]);
  } catch (error) {
    console.error("Could not send the invoice basis", error);
    return { ok: false, message: "Underlaget kunde inte skickas. Försök igen om en stund." };
  }

  await db
    .update(overtimeInvoice)
    .set({ basisSentAt: new Date() })
    .where(and(eq(overtimeInvoice.id, invoiceId), eq(overtimeInvoice.customerId, customerId)));
  return { ok: true, sentTo: loaded.sendTo };
}

/** Sets or clears the invoice number, e.g. once the invoice has been made from the basis. */
export async function updateInvoiceRef(
  customerId: string,
  invoiceId: string,
  values: InvoiceRefValues,
): Promise<Done | Refused> {
  const updated = await db
    .update(overtimeInvoice)
    .set({ invoiceRef: values.invoiceRef })
    .where(and(eq(overtimeInvoice.id, invoiceId), eq(overtimeInvoice.customerId, customerId)))
    .returning({ id: overtimeInvoice.id });
  if (updated.length === 0) return { ok: false, message: "Fakturan finns inte." };
  return { ok: true };
}
