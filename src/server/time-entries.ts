/**
 * Logging, changing and deleting work. Talks to the database and is only called from server
 * functions that have already checked the caller is an admin (see `time-entries.fn.ts`). What is
 * allowed is decided by `time-entry-rules.ts`, and the billed hours by the ledger, never by the
 * form: every started hour is billed, so 3 h 10 min is 4 h.
 */
import { eq } from "drizzle-orm";
import type { z } from "zod";

import { db } from "#/db/index.ts";
import { timeEntry } from "#/db/schema.ts";
import type { timeEntrySchema } from "#/lib/schemas/time-entry.ts";
import { remainingHoursOf, sendAlertsAfterChange, type AlertContext } from "./alerts.ts";
import { loadLedger, type Done, type Refused } from "./customers.ts";
import { billedHoursFor } from "./ledger.ts";
import { checkAddEntry, checkDeleteEntry, checkEditEntry } from "./time-entry-rules.ts";

type TimeEntryValues = z.output<typeof timeEntrySchema>;

export async function addTimeEntry(
  customerId: string,
  loggedBy: string,
  values: TimeEntryValues,
  alerts: AlertContext,
): Promise<Done<{ entryId: string }> | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  const billedHours = billedHoursFor(values.minutesWorked);
  const check = checkAddEntry(loaded.ledger, { workDate: values.workDate, billedHours });
  if (!check.ok) return check;

  const [created] = await db
    .insert(timeEntry)
    .values({ customerId, createdBy: loggedBy, billedHours, ...values })
    .returning({ id: timeEntry.id });
  if (!created) throw new Error("The time entry was not created");
  await sendAlertsAfterChange(customerId, remainingHoursOf(loaded.ledger), alerts);
  return { ok: true, entryId: created.id };
}

export async function updateTimeEntry(
  customerId: string,
  entryId: string,
  values: TimeEntryValues,
  alerts: AlertContext,
): Promise<Done | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  // The entry must belong to this customer: the rule looks for it among this customer's work only.
  const billedHours = billedHoursFor(values.minutesWorked);
  const check = checkEditEntry(loaded.ledger, {
    id: entryId,
    workDate: values.workDate,
    billedHours,
  });
  if (!check.ok) return check;

  await db
    .update(timeEntry)
    .set({ ...values, billedHours })
    .where(eq(timeEntry.id, entryId));
  await sendAlertsAfterChange(customerId, remainingHoursOf(loaded.ledger), alerts);
  return { ok: true };
}

export async function deleteTimeEntry(
  customerId: string,
  entryId: string,
): Promise<Done | Refused> {
  const loaded = await loadLedger(customerId);
  if (!loaded) return { ok: false, message: "Kunden finns inte." };

  const check = checkDeleteEntry(loaded.ledger, entryId);
  if (!check.ok) return check;

  await db.delete(timeEntry).where(eq(timeEntry.id, entryId));
  return { ok: true };
}
