/**
 * The admin's server functions for overtime invoices. Each one starts with `requireAdmin()`.
 */
import { createServerFn } from "@tanstack/react-start";

import { customerIdSchema } from "#/lib/schemas/customer.ts";
import {
  createInvoiceSchema,
  invoiceIdSchema,
  previewInvoiceSchema,
  updateInvoiceRefSchema,
} from "#/lib/schemas/invoice.ts";
import {
  createInvoice,
  listInvoices,
  loadInvoiceBasis,
  previewInvoice,
  sendInvoiceBasis,
  updateInvoiceRef,
} from "./invoices.ts";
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

/** The invoice basis page: what is emailed, and to whom. `null` when there is no such invoice. */
export const getInvoiceBasisFn = createServerFn({ method: "GET" })
  .validator(invoiceIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    const loaded = await loadInvoiceBasis(data.customerId, data.invoiceId);
    return (
      loaded && {
        invoice: loaded.invoice,
        basis: loaded.basis,
        problem: loaded.problem,
        sendTo: loaded.sendTo,
      }
    );
  });

export const sendInvoiceBasisFn = createServerFn({ method: "POST" })
  .validator(invoiceIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    return sendInvoiceBasis(data.customerId, data.invoiceId);
  });

export const updateInvoiceRefFn = createServerFn({ method: "POST" })
  .validator(updateInvoiceRefSchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    return updateInvoiceRef(data.customerId, data.invoiceId, data.invoice);
  });
