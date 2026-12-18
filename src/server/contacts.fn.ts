/**
 * The admin's server functions for a customer's contacts. Each one starts with
 * `requireAdminOf(customerId)`, which only lets the admin of the customer's own org in.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { waitUntil } from "@vercel/functions";

import { addContactSchema, removeContactSchema } from "#/lib/schemas/contact.ts";
import { customerIdSchema } from "#/lib/schemas/customer.ts";
import { addContact, listContacts, removeContact } from "./contacts.ts";
import { requireAdminOf } from "./session.ts";

export const listContactsFn = createServerFn({ method: "GET" })
  .validator(customerIdSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    return { contacts: await listContacts(data.customerId) };
  });

export const addContactFn = createServerFn({ method: "POST" })
  .validator(addContactSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    const loginUrl = new URL("/login", new URL(getRequest().url).origin).toString();
    return addContact(data.customerId, data.contact, loginUrl, waitUntil);
  });

export const removeContactFn = createServerFn({ method: "POST" })
  .validator(removeContactSchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    return removeContact(data.customerId, data.contactId);
  });
