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

export function uniqueName(label: string): string {
  return `${TEST_PREFIX}${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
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

/** Work that bills exactly `billedHours` hours (whole hours of minutes). */
export async function addWorkRow(
  customerId: string,
  workDate: string,
  billedHours: number,
): Promise<void> {
  await sql()`insert into time_entry
      (id, customer_id, work_date, minutes_worked, billed_hours, description, created_by)
    select ${crypto.randomUUID()}, ${customerId}, ${workDate}, ${billedHours * 60}, ${billedHours},
      'e2e', id from "user" where email = ${ADMIN.email}`;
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

/** Removes every test customer and what hangs on it, children first. */
export async function deleteTestCustomers(): Promise<void> {
  const like = `${TEST_PREFIX}%`;
  const db = sql();
  await db`delete from low_balance_alert where customer_id in (select id from customer where name like ${like})`;
  await db`delete from overtime_invoice where customer_id in (select id from customer where name like ${like})`;
  await db`delete from time_entry where customer_id in (select id from customer where name like ${like})`;
  await db`delete from timebank where customer_id in (select id from customer where name like ${like})`;
  await db`delete from customer where name like ${like}`;
}
