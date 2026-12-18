/**
 * The queries that keep orgs apart. They take the database as an argument and open no connection
 * of their own, so the tests run them against a real Postgres (see `org-queries.test.ts`); the app
 * passes its own `db`.
 */
import { and, eq } from "drizzle-orm";
import type { AnyRelations } from "drizzle-orm";
import type { PgAsyncDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { customer, member, user } from "#/db/schema.ts";

/** Any of our databases: the app's (Neon) or a test's (PGlite). Only plain queries are used. */
type Database = PgAsyncDatabase<PgQueryResultHKT, AnyRelations>;

/**
 * Whether the customer belongs to the org. False for another org's customer, for one that does
 * not exist, and for one in no org: to an admin, all three are the same "not found".
 */
export async function customerInOrg(
  database: Database,
  customerId: string,
  organizationId: string,
): Promise<boolean> {
  const rows = await database
    .select({ id: customer.id })
    .from(customer)
    .where(and(eq(customer.id, customerId), eq(customer.organizationId, organizationId)));
  return rows.length > 0;
}

/**
 * Who in an org is told when a customer's timbank runs low: its admins and owner, unless banned.
 * Never an admin of another org, who must not learn the org's customers or their hours.
 */
export async function orgAlertRecipients(
  database: Database,
  organizationId: string,
): Promise<{ readonly name: string; readonly email: string }[]> {
  return database
    .select({ name: user.name, email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, organizationId),
        eq(user.role, "admin"),
        eq(user.banned, false),
      ),
    );
}
