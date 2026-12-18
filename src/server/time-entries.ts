/**
 * Logging, changing and deleting work. Talks to the database and is only called from server
 * functions that have already checked the caller is an admin (see `time-entries.fn.ts`). What is
 * allowed is decided by `time-entry-rules.ts`. The ledger draws the exact time worked from the
 * timbanks: 2 h 10 min takes 2 h 10 min.
 */
import { and, eq } from "drizzle-orm";
import type { z } from "zod";

import { db } from "#/db/index.ts";
import { timeEntry } from "#/db/schema.ts";
import type { timeEntrySchema } from "#/lib/schemas/time-entry.ts";
import { remainingMinutesOf, sendAlertsAfterChange, type AlertContext } from "./alerts.ts";
import { loadLedger, type Done, type Refused } from "./customers.ts";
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

  const check = checkAddEntry(loaded.ledger, {
    workDate: values.workDate,
    minutesWorked: values.minutesWorked,
  });
  if (!check.ok) return check;

  const [created] = await db
    .insert(timeEntry)
    .values({ customerId, createdBy: loggedBy, ...values })
    .returning({ id: timeEntry.id });
  if (!created) throw new Error("The time entry was not created");
  await sendAlertsAfterChange(customerId, remainingMinutesOf(loaded.ledger), alerts);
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
  const check = checkEditEntry(loaded.ledger, {
    id: entryId,
    workDate: values.workDate,
    minutesWorked: values.minutesWorked,
  });
  if (!check.ok) return check;

  // The rule found the entry among this customer's work; the write says so too.
  await db
    .update(timeEntry)
    .set(values)
    .where(and(eq(timeEntry.id, entryId), eq(timeEntry.customerId, customerId)));
  await sendAlertsAfterChange(customerId, remainingMinutesOf(loaded.ledger), alerts);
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

  await db
    .delete(timeEntry)
    .where(and(eq(timeEntry.id, entryId), eq(timeEntry.customerId, customerId)));
  return { ok: true };
}
