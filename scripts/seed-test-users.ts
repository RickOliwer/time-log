/**
 * Creates the test accounts the browser tests log in as: one admin, the owner of a test org, and
 * one customer contact (at a test company in that org). For the DEV database only.
 *
 *   bun run db:seed:test
 *
 * Settings come from .env.local (never committed):
 *   ALLOW_TEST_SEED=true        a switch that only your own machine has, never Vercel
 *   TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD
 *   TEST_CUSTOMER_EMAIL   (a customer has no password: they sign in with a magic link)
 *
 * Safe to run again: accounts that already exist are left alone. It refuses to run in production,
 * without the switch, or with an email that is not on the reserved `.test` domain, so a real
 * person's address can never end up here by mistake.
 */
import { config } from "dotenv";
import { and, eq } from "drizzle-orm";

import { passwordPolicyError } from "#/lib/auth-policy.ts";

config({ path: ".env.local", quiet: true });

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
  fail("Refusing to seed test users in production.");
}
if (process.env.ALLOW_TEST_SEED !== "true") {
  fail("Set ALLOW_TEST_SEED=true in .env.local to seed test users. It is never set on Vercel.");
}

function setting(name: string): string {
  const value = process.env[name];
  if (!value) fail(`${name} is not set in .env.local.`);
  return value;
}

const specs = [
  {
    role: "admin" as const,
    name: "Testadmin",
    email: setting("TEST_ADMIN_EMAIL").toLowerCase(),
    password: setting("TEST_ADMIN_PASSWORD"),
  },
  {
    role: "customer" as const,
    name: "Testkund",
    email: setting("TEST_CUSTOMER_EMAIL").toLowerCase(),
    password: undefined,
  },
];

for (const spec of specs) {
  if (!spec.email.endsWith(".test")) {
    fail(`${spec.email} is not a test address. Test emails must end in .test`);
  }
  const problem = spec.password && passwordPolicyError(spec.password);
  if (problem) fail(`The ${spec.role} test password: ${problem}`);
}

// Imported after dotenv has run, because the database module reads DATABASE_URL on import.
const { db } = await import("#/db/index.ts");
const { account, customer, member, user } = await import("#/db/schema.ts");
const { createAccount } = await import("#/server/accounts.ts");
const { addMember, ensureOrg, membershipOf } = await import("#/server/orgs.ts");

console.log(`Database host: ${new URL(setting("DATABASE_URL")).hostname}`);

const testOrg = await ensureOrg({ name: "E2E Testorg", slug: "e2e-testorg" });

const TEST_COMPANY = "Testkund AB";
let [company] = await db.select().from(customer).where(eq(customer.name, TEST_COMPANY));
if (!company) {
  [company] = await db
    .insert(customer)
    .values({ name: TEST_COMPANY, organizationId: testOrg.id })
    .returning();
  console.log(`Created customer ${TEST_COMPANY}`);
}
if (!company) fail("Could not create the test customer.");
if (company.organizationId !== testOrg.id) {
  await db.update(customer).set({ organizationId: testOrg.id }).where(eq(customer.id, company.id));
  console.log(`  moved ${TEST_COMPANY} into ${testOrg.name}`);
}

/**
 * The test admin owns the test org, also when the account is from before orgs. The migration that
 * brought orgs put every admin of the time in "Capace"; the test admin is moved out of it here.
 * Only ever the test admin, on the dev database (see the checks above).
 */
async function ensureOwner(userId: string): Promise<void> {
  const membership = await membershipOf(userId);
  if (membership?.organizationId === testOrg.id && membership.role === "owner") return;
  if (membership) {
    await db
      .update(member)
      .set({ organizationId: testOrg.id, role: "owner" })
      .where(eq(member.userId, userId));
    console.log(`  moved the admin into ${testOrg.name}, as its owner`);
    return;
  }
  await addMember({ userId, organizationId: testOrg.id, role: "owner" });
  console.log(`  made the admin the owner of ${testOrg.name}`);
}

/** A customer signs in with a magic link and must never have a password, even from an older seed. */
async function removePassword(userId: string): Promise<void> {
  const removed = await db
    .delete(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .returning({ id: account.id });
  if (removed.length > 0) console.log(`  removed the password of the customer`);
}

for (const spec of specs) {
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, spec.email));
  if (existing) {
    console.log(`Already there: ${spec.role} ${spec.email}`);
    if (spec.role === "customer") await removePassword(existing.id);
    if (spec.role === "admin") await ensureOwner(existing.id);
    continue;
  }
  const { user: created } = await createAccount({
    email: spec.email,
    name: spec.name,
    password: spec.password,
    role: spec.role,
    customerId: spec.role === "customer" ? company.id : undefined,
  });
  console.log(`Created ${spec.role} ${spec.email}`);
  if (spec.role === "admin") await ensureOwner(created.id);
}
process.exit(0);
