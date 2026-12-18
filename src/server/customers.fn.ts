/**
 * The admin's server functions for customers and timbanks. Each one about a customer starts with
 * `requireAdminOf(customerId)`, which only lets the admin of the customer's own org in; the list and
 * a new customer use `requireAdmin()` and the admin's org. A route guard only decides which page
 * to show, but a server function can be called directly.
 * Input is validated with the same zod schemas the forms use.
 */
import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

import {
  addTimebankSchema,
  customerIdSchema,
  customerSchema,
  deleteTimebankSchema,
  setMonthlyTimebankSchema,
  updateCustomerSchema,
  updateTimebankSchema,
} from "#/lib/schemas/customer.ts";
import {
  addTimebank,
  createCustomer,
  deleteTimebank,
  getCustomerDetail,
  listCustomerSummaries,
  setMonthlyTimebank,
  stopMonthlyTimebank,
  updateCustomer,
  updateTimebank,
} from "./customers.ts";
import { requireAdmin, requireAdminOf } from "./session.ts";

export const listCustomers = createServerFn({ method: "GET" }).handler(async () => {
  const { organizationId } = await requireAdmin();
  return { customers: await listCustomerSummaries(organizationId) };
});

export const getCustomer = createServerFn({ method: "GET" })
  .validator(customerIdSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    const detail = await getCustomerDetail(data.customerId);
    if (!detail) throw notFound();
    return detail;
  });

export const createCustomerFn = createServerFn({ method: "POST" })
  .validator(customerSchema)
  .handler(async ({ data }) => {
    const { organizationId } = await requireAdmin();
    return createCustomer(data, organizationId);
  });

export const updateCustomerFn = createServerFn({ method: "POST" })
  .validator(updateCustomerSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    const { customerId, ...values } = data;
    return updateCustomer(customerId, values);
  });

export const addTimebankFn = createServerFn({ method: "POST" })
  .validator(addTimebankSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    const { customerId, ...values } = data;
    return addTimebank(customerId, values);
  });

export const updateTimebankFn = createServerFn({ method: "POST" })
  .validator(updateTimebankSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    const { customerId, timebankId, ...values } = data;
    return updateTimebank(customerId, timebankId, values);
  });

export const deleteTimebankFn = createServerFn({ method: "POST" })
  .validator(deleteTimebankSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    return deleteTimebank(data.customerId, data.timebankId);
  });

export const setMonthlyTimebankFn = createServerFn({ method: "POST" })
  .validator(setMonthlyTimebankSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    const { customerId, ...values } = data;
    return setMonthlyTimebank(customerId, values);
  });

export const stopMonthlyTimebankFn = createServerFn({ method: "POST" })
  .validator(customerIdSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    return stopMonthlyTimebank(data.customerId);
  });
