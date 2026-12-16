/**
 * Creates the test accounts the browser tests log in as: one admin and one customer contact (at a
 * test company). For the DEV database only.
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
const { account, customer, user } = await import("#/db/schema.ts");
const { createAccount } = await import("#/server/accounts.ts");

console.log(`Database host: ${new URL(setting("DATABASE_URL")).hostname}`);

const TEST_COMPANY = "Testkund AB";
let [company] = await db.select().from(customer).where(eq(customer.name, TEST_COMPANY));
if (!company) {
  [company] = await db.insert(customer).values({ name: TEST_COMPANY }).returning();
  console.log(`Created customer ${TEST_COMPANY}`);
}
if (!company) fail("Could not create the test customer.");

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
    continue;
  }
  await createAccount({
    email: spec.email,
    name: spec.name,
    password: spec.password,
    role: spec.role,
    customerId: spec.role === "customer" ? company.id : undefined,
  });
  console.log(`Created ${spec.role} ${spec.email}`);
}
process.exit(0);
