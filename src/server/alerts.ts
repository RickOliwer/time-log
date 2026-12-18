/**
 * Low-balance alerts: after work is logged or changed, tell the admins if the time just ran low
 * or ran out. The customer's contacts are told too, but only when the customer has asked for it
 * (the `alertContacts` switch, off by default). Which alert is due is decided by the ledger's
 * `alertsToSend`, and who gets which email by `lowBalanceMessages`, both pure.
 *
 * Each kind is sent once per timbank: a row in `low_balance_alert` is written first, and only a
 * kind that was newly written is sent, so two saves in the same second can't send it twice. The
 * trade-off is that if the email then fails, it is logged and not retried. A failed alert never
 * undoes the work that was logged.
 */

import { eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { lowBalanceAlert } from "#/db/schema.ts";
import { listContacts } from "./contacts.ts";
import { loadLedger } from "./customers.ts";
import { sendEmail } from "./email.ts";
import { alertsToSend, balance } from "./ledger.ts";
import { lowBalanceMessages } from "./low-balance-messages.ts";
import { orgAlertRecipients } from "./org-queries.ts";
import type { CustomerLedger } from "./timebank-rules.ts";

/** Where the links in the emails point, and how an email is sent in the background. */
export interface AlertContext {
  readonly origin: string;
  readonly notify: (send: Promise<void>) => void;
}

/** Minutes left, or null when the data doesn't add up (then no alert is sent on a guess). */
export function remainingMinutesOf(ledger: CustomerLedger): number | null {
  try {
    return balance(ledger).remainingMinutes;
  } catch {
    return null;
  }
}

export async function sendAlertsAfterChange(
  customerId: string,
  remainingBefore: number | null,
  context: AlertContext,
): Promise<void> {
  try {
    if (remainingBefore === null) return;

    const loaded = await loadLedger(customerId);
    if (!loaded) return;

    const remainingAfter = remainingMinutesOf(loaded.ledger);
    // Alerts belong to the newest timbank: buying a new one starts the counting again.
    const newestBank = loaded.bankRows.at(-1);
    if (remainingAfter === null || !newestBank) return;

    const alreadySent = await db
      .select({ kind: lowBalanceAlert.kind })
      .from(lowBalanceAlert)
      .where(eq(lowBalanceAlert.timebankId, newestBank.id));

    const due = alertsToSend({
      remainingMinutesBefore: remainingBefore,
      remainingMinutesAfter: remainingAfter,
      thresholdHours: loaded.customer.lowBalanceThresholdHours,
      alreadySent: alreadySent.map((row) => row.kind),
    });
    if (due.length === 0) return;

    const claimed = await db
      .insert(lowBalanceAlert)
      .values(due.map((kind) => ({ customerId, timebankId: newestBank.id, kind })))
      .onConflictDoNothing()
      .returning({ kind: lowBalanceAlert.kind });
    if (claimed.length === 0) return;

    // The admins of the customer's own org: another org's must not learn of its customers.
    const organizationId = loaded.customer.organizationId;
    const [admins, contacts] = await Promise.all([
      organizationId ? orgAlertRecipients(db, organizationId) : [],
      listContacts(customerId),
    ]);

    const messages = lowBalanceMessages({
      kinds: claimed.map((row) => row.kind),
      company: loaded.customer.name,
      remainingMinutes: remainingAfter,
      hourlyRateSek: loaded.customer.hourlyRateSek,
      adminUrl: new URL(`/admin/kunder/${customerId}`, context.origin).toString(),
      portalUrl: new URL("/portal", context.origin).toString(),
      admins,
      contacts,
      alertContacts: loaded.customer.alertContacts,
    });

    for (const message of messages) {
      context.notify(
        sendEmail(message.to, message.content).catch((error: unknown) => {
          console.error("Could not send a low-balance email", error);
        }),
      );
    }
  } catch (error) {
    console.error("Could not send the low-balance alerts", error);
  }
}
