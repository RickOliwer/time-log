/**
 * The admin's server functions for logged work. Each one starts with `requireAdminOf(customerId)`,
 * which only lets the admin of the customer's own org in: a route guard only decides which page to
 * show, but a server function can be called directly.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { waitUntil } from "@vercel/functions";

import {
  addTimeEntrySchema,
  deleteTimeEntrySchema,
  updateTimeEntrySchema,
} from "#/lib/schemas/time-entry.ts";
import { requireAdminOf } from "./session.ts";
import { addTimeEntry, deleteTimeEntry, updateTimeEntry } from "./time-entries.ts";

/** Alert emails link back to this site, and are sent after the response, not before it. */
function alertContext() {
  return { origin: new URL(getRequest().url).origin, notify: waitUntil };
}

export const addTimeEntryFn = createServerFn({ method: "POST" })
  .validator(addTimeEntrySchema)
  .handler(async ({ data }) => {
    const admin = await requireAdminOf(data.customerId);
    // Who logged it comes from the session, never from the request.
    return addTimeEntry(data.customerId, admin.id, data.entry, alertContext());
  });

export const updateTimeEntryFn = createServerFn({ method: "POST" })
  .validator(updateTimeEntrySchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    return updateTimeEntry(data.customerId, data.entryId, data.entry, alertContext());
  });

export const deleteTimeEntryFn = createServerFn({ method: "POST" })
  .validator(deleteTimeEntrySchema)
  .handler(async ({ data }) => {
    await requireAdminOf(data.customerId);
    return deleteTimeEntry(data.customerId, data.entryId);
  });
