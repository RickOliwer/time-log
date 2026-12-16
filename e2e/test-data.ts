import { neon } from "@neondatabase/serverless";

import { ADMIN } from "./test-accounts.ts"; // also loads .env.local

/**
 * Test customers are created straight in the dev database. Work logging and invoicing have no
 * screens yet (later PRs), and a test should not click through ten forms to set the scene.
 * Everything is named "E2E …" so it can be found and removed again.
 */
export const TEST_PREFIX = "E2E ";

function sql() {
  return neon(process.env.DATABASE_URL ?? "");
}

/**
 * Names and cleanup for one spec file. Spec files run in parallel, so each gets its own prefix and
 * only ever removes its own customers, never another file's.
 */
export function testNames(tag: string) {
  const prefix = `${TEST_PREFIX}${tag} `;
  return {
    prefix,
    uniqueName: (label: string) =>
      `${prefix}${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    cleanup: () => deleteCustomersStartingWith(prefix),
  };
}

export async function createCustomerRow(
  name: string,
  options: { thresholdHours?: number; hourlyRateSek?: number } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  await sql()`insert into customer (id, name, hourly_rate_sek, low_balance_threshold_hours)
    values (${id}, ${name}, ${options.hourlyRateSek ?? 1250}, ${options.thresholdHours ?? 5})`;
  return id;
}

export async function addBankRow(
  customerId: string,
  hours: number,
  purchasedAt: string,
  priceSek = 0,
): Promise<string> {
  const id = crypto.randomUUID();
  await sql()`insert into timebank (id, customer_id, hours, price_sek, purchased_at)
    values (${id}, ${customerId}, ${hours}, ${priceSek}, ${purchasedAt})`;
  return id;
}

/**
 * One piece of work. By default it is whole hours of minutes. Pass `minutes` for something like
 * 190 minutes: `billedHours` must then be the rounded-up hours, which the database checks.
 */
export async function addWorkRow(
  customerId: string,
  workDate: string,
  billedHours: number,
  options: { minutes?: number; description?: string } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  await sql()`insert into time_entry
      (id, customer_id, work_date, minutes_worked, billed_hours, description, created_by)
    select ${id}, ${customerId}, ${workDate}, ${options.minutes ?? billedHours * 60},
      ${billedHours}, ${options.description ?? "e2e"}, id
    from "user" where email = ${ADMIN.email}`;
  return id;
}

/** The email of the user who logged the work with this description. */
export async function whoLoggedWork(description: string): Promise<string | undefined> {
  const rows = await sql()`select u.email from time_entry t join "user" u on u.id = t.created_by
    where t.description = ${description}`;
  return (rows[0] as { email?: string } | undefined)?.email;
}

export async function addInvoiceRow(
  customerId: string,
  hours: number,
  invoicedThrough: string,
  rateSek = 1250,
): Promise<void> {
  await sql()`insert into overtime_invoice
      (id, customer_id, hours, rate_sek, amount_sek, invoiced_through)
    values (${crypto.randomUUID()}, ${customerId}, ${hours}, ${rateSek}, ${hours * rateSek},
      ${invoicedThrough})`;
}

/** Removes the customers whose name starts with `prefix`, and what hangs on them, children first. */
export async function deleteCustomersStartingWith(prefix: string): Promise<void> {
  const like = `${prefix}%`;
  const db = sql();
  await db`delete from low_balance_alert where customer_id in (select id from customer where name like ${like})`;
  await db`delete from overtime_invoice where customer_id in (select id from customer where name like ${like})`;
  await db`delete from time_entry where customer_id in (select id from customer where name like ${like})`;
  await db`delete from timebank where customer_id in (select id from customer where name like ${like})`;
  await db`delete from customer where name like ${like}`;
}

/** Removes every test customer from every spec file. For a manual cleanup, never inside a spec. */
export function deleteTestCustomers(): Promise<void> {
  return deleteCustomersStartingWith(TEST_PREFIX);
}
