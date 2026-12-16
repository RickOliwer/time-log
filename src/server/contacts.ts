/**
 * The people at a customer who may sign in and see its timbank. Talks to the database and is only
 * called from server functions that have already checked the caller is an admin
 * (`contacts.fn.ts`).
 *
 * A contact is a user with role "customer" and a `customerId`. Every query here is scoped by both
 * the customer and the role, so this code can never list, change or remove an admin, or a contact
 * of another company, by mixing up an id.
 */
import { and, asc, eq } from "drizzle-orm";
import type { z } from "zod";

import { db } from "#/db/index.ts";
import { customer, user } from "#/db/schema.ts";
import type { contactSchema } from "#/lib/schemas/contact.ts";
import { createAccount } from "./accounts.ts";
import type { Done, Refused } from "./customers.ts";
import { contactAddedEmail } from "./email-templates.ts";
import { sendEmail } from "./email.ts";

type ContactValues = z.output<typeof contactSchema>;

export interface ContactRow {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}

export async function listContacts(customerId: string): Promise<readonly ContactRow[]> {
  return db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(and(eq(user.customerId, customerId), eq(user.role, "customer")))
    .orderBy(asc(user.name), asc(user.createdAt));
}

/**
 * Adds a contact and tells them by email that they can sign in. The email is handed to `notify`
 * so the caller decides how it is sent (in the background, in production).
 */
export async function addContact(
  customerId: string,
  values: ContactValues,
  loginUrl: string,
  notify: (send: Promise<void>) => void,
): Promise<Done | Refused> {
  const [company] = await db
    .select({ name: customer.name })
    .from(customer)
    .where(eq(customer.id, customerId));
  if (!company) return { ok: false, message: "Kunden finns inte." };

  // An address is one person: it can't also be an admin, or a contact of another company.
  const [taken] = await db.select({ id: user.id }).from(user).where(eq(user.email, values.email));
  if (taken) return { ok: false, message: "Den e-postadressen används redan." };

  await createAccount({ ...values, role: "customer", customerId });

  // A failed email must not undo the contact: they can still ask for a link on the login page.
  notify(
    sendEmail(
      values.email,
      contactAddedEmail({ name: values.name, company: company.name, loginUrl }),
    ).catch((error: unknown) => {
      console.error("Could not send the welcome email to a new contact", error);
    }),
  );
  return { ok: true };
}

/**
 * Removes a contact for good. Their sessions go with them, so they are signed out at once. Only a
 * customer contact of this customer can be removed: anything else is "not found".
 */
export async function removeContact(
  customerId: string,
  contactId: string,
): Promise<Done | Refused> {
  const removed = await db
    .delete(user)
    .where(and(eq(user.id, contactId), eq(user.customerId, customerId), eq(user.role, "customer")))
    .returning({ id: user.id });

  return removed.length > 0 ? { ok: true } : { ok: false, message: "Kontakten finns inte." };
}
