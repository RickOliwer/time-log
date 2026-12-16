/**
 * The admin's server functions for overtime invoices. Each one starts with `requireAdmin()`.
 */
import { createServerFn } from "@tanstack/react-start";

import { customerIdSchema } from "#/lib/schemas/customer.ts";
import { createInvoiceSchema, previewInvoiceSchema } from "#/lib/schemas/invoice.ts";
import { createInvoice, listInvoices, previewInvoice } from "./invoices.ts";
import { requireAdmin } from "./session.ts";

export const listInvoicesFn = createServerFn({ method: "GET" })
  .validator(customerIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    return { invoices: await listInvoices(data.customerId) };
  });

export const previewInvoiceFn = createServerFn({ method: "GET" })
  .validator(previewInvoiceSchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    return previewInvoice(data.customerId, data.through);
  });

export const createInvoiceFn = createServerFn({ method: "POST" })
  .validator(createInvoiceSchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    return createInvoice(data.customerId, data.invoice);
  });
