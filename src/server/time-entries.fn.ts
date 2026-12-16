/**
 * The admin's server functions for logged work. Each one starts with `requireAdmin()`: a route
 * guard only decides which page to show, but a server function can be called directly.
 */
import { createServerFn } from "@tanstack/react-start";

import {
  addTimeEntrySchema,
  deleteTimeEntrySchema,
  updateTimeEntrySchema,
} from "#/lib/schemas/time-entry.ts";
import { requireAdmin } from "./session.ts";
import { addTimeEntry, deleteTimeEntry, updateTimeEntry } from "./time-entries.ts";

export const addTimeEntryFn = createServerFn({ method: "POST" })
  .validator(addTimeEntrySchema)
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    // Who logged it comes from the session, never from the request.
    return addTimeEntry(data.customerId, admin.id, data.entry);
  });

export const updateTimeEntryFn = createServerFn({ method: "POST" })
  .validator(updateTimeEntrySchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    return updateTimeEntry(data.customerId, data.entryId, data.entry);
  });

export const deleteTimeEntryFn = createServerFn({ method: "POST" })
  .validator(deleteTimeEntrySchema)
  .handler(async ({ data }) => {
    await requireAdmin();
    return deleteTimeEntry(data.customerId, data.entryId);
  });
