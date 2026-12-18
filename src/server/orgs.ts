/**
 * Orgs: the businesses that use Timbank. An admin belongs to exactly one (the database allows one
 * membership per person), and everything they see is scoped to it.
 *
 * Only trusted code calls these: setup scripts, and server functions that have checked who is
 * asking. Memberships are written here, not through the organization plugin's endpoints, which
 * the browser can't reach (`isServerOnlyAuthPath`).
 */
import { eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { member, organization } from "#/db/schema.ts";
import type { OrgRole } from "./access.ts";

/** The org with this slug, or null. */
export async function findOrgBySlug(slug: string) {
  const [row] = await db
    .select({ id: organization.id, name: organization.name, slug: organization.slug })
    .from(organization)
    .where(eq(organization.slug, slug));
  return row ?? null;
}

/** The org with this slug, created when it does not exist yet. */
export async function ensureOrg(input: { readonly name: string; readonly slug: string }) {
  const existing = await findOrgBySlug(input.slug);
  if (existing) return existing;
  await db
    .insert(organization)
    .values({ id: crypto.randomUUID(), name: input.name, slug: input.slug, createdAt: new Date() })
    .onConflictDoNothing();
  const created = await findOrgBySlug(input.slug);
  if (!created) throw new Error(`The org ${input.slug} was not created`);
  return created;
}

/**
 * Makes a person a member of an org. Refused by the database when they already belong to one:
 * an admin works in one org only.
 */
export async function addMember(input: {
  readonly userId: string;
  readonly organizationId: string;
  readonly role: OrgRole;
}): Promise<void> {
  await db.insert(member).values({
    id: crypto.randomUUID(),
    organizationId: input.organizationId,
    userId: input.userId,
    role: input.role,
    createdAt: new Date(),
  });
}

/** The org a person belongs to and their role there, or null. */
export async function membershipOf(userId: string) {
  const [row] = await db
    .select({ organizationId: member.organizationId, role: member.role })
    .from(member)
    .where(eq(member.userId, userId));
  return row ?? null;
}
