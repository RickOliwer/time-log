import { z } from "zod";

import { customerIdSchema } from "#/lib/schemas/customer.ts";

const through = z.iso.date("Ange ett giltigt datum");

/** What the admin fills in to invoice overtime. An empty invoice number means none, stored as null. */
export const invoiceSchema = z.object({
  through,
  invoiceRef: z
    .string()
    .trim()
    .max(60, "Fakturanumret får vara högst 60 tecken")
    .transform((value) => (value === "" ? null : value)),
});

export const previewInvoiceSchema = customerIdSchema.extend({ through });
export const createInvoiceSchema = customerIdSchema.extend({ invoice: invoiceSchema });

export type InvoiceFormValues = z.input<typeof invoiceSchema>;
