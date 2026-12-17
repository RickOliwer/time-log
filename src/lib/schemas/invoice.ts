import { z } from "zod";

import { customerIdSchema } from "#/lib/schemas/customer.ts";

const through = z.iso.date("Ange ett giltigt datum");

/** An empty invoice number means none, stored as null. */
const invoiceRef = z
  .string()
  .trim()
  .max(60, "Fakturanumret får vara högst 60 tecken")
  .transform((value) => (value === "" ? null : value));

/** What the admin fills in to invoice overtime. */
export const invoiceSchema = z.object({ through, invoiceRef });

/** Changing the invoice number afterwards, e.g. once the invoice has been made from the basis. */
export const invoiceRefSchema = z.object({ invoiceRef });

export const previewInvoiceSchema = customerIdSchema.extend({ through });
export const createInvoiceSchema = customerIdSchema.extend({ invoice: invoiceSchema });

export const invoiceIdSchema = customerIdSchema.extend({ invoiceId: z.string().trim().min(1) });
export const updateInvoiceRefSchema = invoiceIdSchema.extend({ invoice: invoiceRefSchema });

export type InvoiceFormValues = z.input<typeof invoiceSchema>;
export type InvoiceRefFormValues = z.input<typeof invoiceRefSchema>;
