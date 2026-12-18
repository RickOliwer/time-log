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

/** The org the test admin owns (made by `bun run db:seed:test`). */
export const TEST_ORG_SLUG = "e2e-testorg";
/** Another business, for tests that its data stays out of the test admin's sight. */
export const OTHER_ORG_SLUG = "e2e-annan-org";

const orgIds = new Map<string, string>();

/** The id of an org by its slug. The other org is made the first time it is asked for. */
export async function orgId(slug: string): Promise<string> {
  const known = orgIds.get(slug);
  if (known) return known;
  if (slug === OTHER_ORG_SLUG) {
    await sql()`insert into organization (id, name, slug, created_at)
      values (${crypto.randomUUID()}, 'E2E Annan org', ${slug}, now())
      on conflict (slug) do nothing`;
  }
  const rows = await sql()`select id from organization where slug = ${slug}`;
  const id = (rows[0] as { id?: string } | undefined)?.id;
  if (!id) throw new Error(`No org "${slug}". Run bun run db:seed:test.`);
  orgIds.set(slug, id);
  return id;
}

/** A customer, in the test admin's org unless `org` names another (by slug). */
export async function createCustomerRow(
  name: string,
  options: { thresholdHours?: number; hourlyRateSek?: number; orgNr?: string; org?: string } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  const organizationId = await orgId(options.org ?? TEST_ORG_SLUG);
  await sql()`insert into customer
      (id, organization_id, name, org_nr, hourly_rate_sek, low_balance_threshold_hours)
    values (${id}, ${organizationId}, ${name}, ${options.orgNr ?? null},
      ${options.hourlyRateSek ?? 1250}, ${options.thresholdHours ?? 5})`;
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
 * One piece of work of whole hours. Pass `minutes` instead for something like 190 minutes; the
 * hours are then ignored.
 */
export async function addWorkRow(
  customerId: string,
  workDate: string,
  hours: number,
  options: { minutes?: number; description?: string } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  await sql()`insert into time_entry
      (id, customer_id, work_date, minutes_worked, description, created_by)
    select ${id}, ${customerId}, ${workDate}, ${options.minutes ?? hours * 60},
      ${options.description ?? "e2e"}, id
    from "user" where email = ${ADMIN.email}`;
  return id;
}

/** The email of the user who logged the work with this description. */
export async function whoLoggedWork(description: string): Promise<string | undefined> {
  const rows = await sql()`select u.email from time_entry t join "user" u on u.id = t.created_by
    where t.description = ${description}`;
  return (rows[0] as { email?: string } | undefined)?.email;
}

/** An invoice for whole hours of overtime, or for `minutes` when given (the hours are then ignored). */
export async function addInvoiceRow(
  customerId: string,
  hours: number,
  invoicedThrough: string,
  rateSek = 1250,
  minutes = hours * 60,
): Promise<void> {
  // Billed by the minute, rounded to whole kronor, as the database checks.
  const amountSek = Math.floor((minutes * rateSek + 30) / 60);
  await sql()`insert into overtime_invoice
      (id, customer_id, minutes, rate_sek, amount_sek, invoiced_through)
    values (${crypto.randomUUID()}, ${customerId}, ${minutes}, ${rateSek}, ${amountSek},
      ${invoicedThrough})`;
}

/** The invoices recorded for a customer, oldest first. */
export async function invoiceRecords(customerId: string) {
  const rows = await sql()`select id, minutes, rate_sek, amount_sek, invoice_ref, basis_sent_at,
      invoiced_through::text as invoiced_through
    from overtime_invoice where customer_id = ${customerId} order by invoiced_through`;
  return rows.map((row) => ({
    id: row.id as string,
    minutes: row.minutes as number,
    rateSek: row.rate_sek as number,
    amountSek: row.amount_sek as number,
    invoiceRef: row.invoice_ref as string | null,
    invoicedThrough: row.invoiced_through as string,
    basisSentAt: row.basis_sent_at as Date | null,
  }));
}

/** The low-balance alerts sent for a customer: which kind, for which timbank. */
export async function alertRecords(customerId: string) {
  const rows = await sql()`select kind, timebank_id from low_balance_alert
    where customer_id = ${customerId} order by sent_at, kind`;
  return rows.map((row) => ({ kind: row.kind as string, timebankId: row.timebank_id as string }));
}

/** Whether a customer's contacts get the low-balance emails (the switch on the customer page). */
export async function alertsContacts(customerId: string): Promise<boolean | undefined> {
  const rows = await sql()`select alert_contacts from customer where id = ${customerId}`;
  return (rows[0] as { alert_contacts?: boolean } | undefined)?.alert_contacts;
}

/** The company a signed-in test user belongs to. */
export async function companyOfUser(email: string): Promise<string> {
  const rows = await sql()`select customer_id from "user" where email = ${email}`;
  const id = (rows[0] as { customer_id?: string | null } | undefined)?.customer_id;
  if (!id) throw new Error(`${email} has no company. Run bun run db:seed:test.`);
  return id;
}

/** Empties a company of banks, work and invoices, for a test that sets up exactly what it needs. */
export async function clearCompanyData(customerId: string): Promise<void> {
  const db = sql();
  // First, so no monthly timbank is made again while the rest is cleared.
  await db`update customer set monthly_hours = null, monthly_price_sek = null,
    monthly_from_month = null where id = ${customerId}`;
  await db`delete from low_balance_alert where customer_id = ${customerId}`;
  await db`delete from overtime_invoice where customer_id = ${customerId}`;
  await db`delete from time_entry where customer_id = ${customerId}`;
  await db`delete from timebank where customer_id = ${customerId}`;
}

/** What is stored for a contact: their role, company, and whether they have a password. */
export async function contactRecord(email: string) {
  const rows = await sql()`select u.id, u.role, u.customer_id, u.email_verified,
      exists (select 1 from account a where a.user_id = u.id and a.provider_id = 'credential') as has_password
    from "user" u where u.email = ${email}`;
  const row = rows[0] as
    | {
        id: string;
        role: string;
        customer_id: string | null;
        email_verified: boolean;
        has_password: boolean;
      }
    | undefined;
  return row
    ? {
        id: row.id,
        role: row.role,
        customerId: row.customer_id,
        emailVerified: row.email_verified,
        hasPassword: row.has_password,
      }
    : undefined;
}

/** Adds a contact straight in the database, for a test that is not about adding one. */
export async function addContactRow(customerId: string, name: string, email: string) {
  await sql()`insert into "user" (id, name, email, email_verified, role, customer_id)
    values (${crypto.randomUUID()}, ${name}, ${email}, true, 'customer', ${customerId})`;
}

/** Removes the customers whose name starts with `prefix`, and what hangs on them, children first. */
export async function deleteCustomersStartingWith(prefix: string): Promise<void> {
  const like = `${prefix}%`;
  const db = sql();
  // A contact belongs to a company by id only. Their sessions and accounts go with them.
  await db`delete from "user" where role = 'customer' and customer_id in (select id from customer where name like ${like})`;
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

/**
 * A month (`YYYY-MM`) counted from this month in Sweden: 0 is this month, -2 two months ago. The
 * app makes monthly timbanks up to the real today, so the tests count from it too.
 */
export function swedishMonth(offset = 0): string {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  const [year, month] = today.split("-").map(Number) as [number, number];
  const index = year * 12 + (month - 1) + offset;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Starts a monthly timbank straight in the database. */
export async function setMonthlyRow(
  customerId: string,
  hours: number,
  priceSek: number,
  fromMonth: string,
): Promise<void> {
  await sql()`update customer set monthly_hours = ${hours}, monthly_price_sek = ${priceSek},
    monthly_from_month = ${fromMonth} where id = ${customerId}`;
}

/**
 * Everything stored for a customer, in a stable order: to check that nothing about it changed.
 */
export async function customerSnapshot(customerId: string) {
  const db = sql();
  const [customer, banks, entries, invoices, contacts] = await Promise.all([
    db`select name, org_nr, hourly_rate_sek, low_balance_threshold_hours, alert_contacts,
        monthly_hours, monthly_price_sek, monthly_from_month, archived_at, organization_id
      from customer where id = ${customerId}`,
    db`select id, hours, price_sek, purchased_at::text, note, month from timebank
      where customer_id = ${customerId} order by id`,
    db`select id, work_date::text, minutes_worked, description from time_entry
      where customer_id = ${customerId} order by id`,
    db`select id, minutes, amount_sek, invoice_ref, basis_sent_at, invoiced_through::text
      from overtime_invoice where customer_id = ${customerId} order by id`,
    db`select id, name, email from "user" where customer_id = ${customerId} order by id`,
  ]);
  return { customer, banks, entries, invoices, contacts };
}

/** The newest invitation to this address, as the emailed link carries it. */
export async function latestInvitation(email: string) {
  const rows = await sql()`select id, status, role, organization_id from invitation
    where email = ${email} order by created_at desc limit 1`;
  const row = rows[0] as
    | { id: string; status: string; role: string; organization_id: string }
    | undefined;
  if (!row) throw new Error(`No invitation to ${email}`);
  return { id: row.id, status: row.status, role: row.role, organizationId: row.organization_id };
}

/** An invitation straight in the database, to an org by slug. Returns its id. */
export async function addInvitationRow(
  email: string,
  org: string,
  options: { role?: "owner" | "admin"; expiresInMinutes?: number } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  const organizationId = await orgId(org);
  const minutes = options.expiresInMinutes ?? 7 * 24 * 60;
  await sql()`insert into invitation (id, organization_id, email, role, status, expires_at, inviter_id)
    select ${id}, ${organizationId}, ${email}, ${options.role ?? "admin"}, 'pending',
      now() + make_interval(mins => ${minutes}), id
    from "user" where email = ${ADMIN.email}`;
  return id;
}

/** An admin straight in the database, as a member of an org by slug. Returns their member id. */
export async function addAdminRow(email: string, org: string, role: "owner" | "admin" = "admin") {
  const userId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const db = sql();
  await db`insert into "user" (id, name, email, email_verified, role)
    values (${userId}, ${`Admin ${email}`}, ${email}, true, 'admin')`;
  await db`insert into member (id, organization_id, user_id, role, created_at)
    values (${memberId}, ${await orgId(org)}, ${userId}, ${role}, now())`;
  return memberId;
}

/** What is stored for an admin: their org and role, whether they are banned, and their sessions. */
export async function adminRecord(email: string) {
  const rows = await sql()`select u.banned, m.role, o.slug,
      (select count(*)::int from session s where s.user_id = u.id) as sessions
    from "user" u left join member m on m.user_id = u.id
    left join organization o on o.id = m.organization_id where u.email = ${email}`;
  const row = rows[0] as
    | { banned: boolean | null; role: string | null; slug: string | null; sessions: number }
    | undefined;
  return row ?? null;
}

/** Removes the people and invitations whose address ends in `@domain`. */
export async function deletePeopleAt(domain: string): Promise<void> {
  const like = `%@${domain}`;
  const db = sql();
  await db`delete from invitation where email like ${like}`;
  // Their memberships, sessions and accounts go with them.
  await db`delete from "user" where email like ${like}`;
}
