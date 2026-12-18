/**
 * The people of an org: its members (owner and admins) and the invitations to join it. Every
 * query is scoped by the org of the admin who asks, so an owner can never see or change another
 * org's people. The rules are in `org-rules.ts`; server functions check who is asking first (see
 * `org-admins.fn.ts`).
 *
 * The organization plugin's own endpoints are closed to browsers (`isServerOnlyAuthPath`), so the
 * invitations are written to its `invitation` table here, and sent with our own email.
 */
import { and, asc, eq, gt } from "drizzle-orm";

import { db } from "#/db/index.ts";
import { invitation, member, organization, session, user } from "#/db/schema.ts";
import type { AdminSession, OrgRole } from "./access.ts";
import { createAccount } from "./accounts.ts";
import type { Done, Refused } from "./customers.ts";
import { sendEmail } from "./email.ts";
import { invitationEmail } from "./email-templates.ts";
import {
  checkAcceptInvitation,
  checkChangeRole,
  checkInvite,
  checkRemoveMember,
  INVITATION_VALID_DAYS,
  invitationExpiresAt,
} from "./org-rules.ts";
import { addMember } from "./orgs.ts";

export interface MemberRow {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: string;
  readonly joinedAt: string;
}

export interface InvitationRow {
  readonly id: string;
  readonly email: string;
  readonly role: string;
  /** ISO time. Past it, the invitation can no longer be accepted. */
  readonly expiresAt: string;
}

/** The org's members, owners first, and its invitations that have not been answered. */
export async function listOrgPeople(organizationId: string): Promise<{
  readonly members: readonly MemberRow[];
  readonly invitations: readonly InvitationRow[];
}> {
  const [members, invitations] = await Promise.all([
    db
      .select({
        id: member.id,
        name: user.name,
        email: user.email,
        role: member.role,
        joinedAt: member.createdAt,
      })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.organizationId, organizationId))
      .orderBy(asc(member.role), asc(user.name)),
    db
      .select({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
      })
      .from(invitation)
      .where(and(eq(invitation.organizationId, organizationId), eq(invitation.status, "pending")))
      .orderBy(asc(invitation.email)),
  ]);
  return {
    // "admin" sorts before "owner": put the owners first.
    members: [...members]
      .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"))
      .map((row) => ({ ...row, joinedAt: row.joinedAt.toISOString() })),
    invitations: invitations.map((row) => ({
      ...row,
      role: row.role ?? "admin",
      expiresAt: row.expiresAt.toISOString(),
    })),
  };
}

async function hasAccount(email: string): Promise<boolean> {
  const rows = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  return rows.length > 0;
}

async function orgName(organizationId: string): Promise<string> {
  const [row] = await db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, organizationId));
  if (!row) throw new Error(`No org ${organizationId}`);
  return row.name;
}

/** Where an invitation is accepted. */
export function invitationLink(origin: string, invitationId: string): string {
  const url = new URL("/inbjudan", origin);
  url.searchParams.set("id", invitationId);
  return url.toString();
}

function sendInvitation(
  owner: AdminSession,
  name: string,
  to: { readonly id: string; readonly email: string; readonly role: OrgRole },
  origin: string,
  notify: (send: Promise<void>) => void,
): void {
  // In the background, like the other emails: a failed email doesn't undo the invitation, and the
  // owner can send it again.
  notify(
    sendEmail(
      to.email,
      invitationEmail({
        orgName: name,
        inviterName: owner.name,
        role: to.role,
        link: invitationLink(origin, to.id),
        validForDays: INVITATION_VALID_DAYS,
      }),
    ).catch((error: unknown) => {
      console.error("Could not send an invitation", error);
    }),
  );
}

/**
 * Invites someone to the owner's org. An earlier unanswered invitation of the same address to the
 * same org is withdrawn, so only the newest link works.
 */
export async function inviteAdmin(
  owner: AdminSession,
  values: { readonly email: string; readonly role: OrgRole },
  origin: string,
  notify: (send: Promise<void>) => void,
): Promise<Done | Refused> {
  const check = checkInvite({ hasAccount: await hasAccount(values.email) });
  if (!check.ok) return check;

  await db
    .update(invitation)
    .set({ status: "canceled" })
    .where(
      and(
        eq(invitation.organizationId, owner.organizationId),
        eq(invitation.email, values.email),
        eq(invitation.status, "pending"),
      ),
    );
  const id = crypto.randomUUID();
  await db.insert(invitation).values({
    id,
    organizationId: owner.organizationId,
    email: values.email,
    role: values.role,
    status: "pending",
    expiresAt: invitationExpiresAt(new Date()),
    inviterId: owner.id,
  });
  sendInvitation(owner, await orgName(owner.organizationId), { id, ...values }, origin, notify);
  return { ok: true };
}

/** Sends an unanswered invitation again, valid for another full week. */
export async function resendInvitation(
  owner: AdminSession,
  invitationId: string,
  origin: string,
  notify: (send: Promise<void>) => void,
): Promise<Done | Refused> {
  const [row] = await db
    .update(invitation)
    .set({ expiresAt: invitationExpiresAt(new Date()), inviterId: owner.id })
    .where(
      and(
        eq(invitation.id, invitationId),
        eq(invitation.organizationId, owner.organizationId),
        eq(invitation.status, "pending"),
      ),
    )
    .returning({ id: invitation.id, email: invitation.email, role: invitation.role });
  if (!row) return { ok: false, message: "Inbjudan finns inte längre." };

  const role: OrgRole = row.role === "owner" ? "owner" : "admin";
  sendInvitation(
    owner,
    await orgName(owner.organizationId),
    { id: row.id, email: row.email, role },
    origin,
    notify,
  );
  return { ok: true };
}

/** Withdraws an unanswered invitation: its link stops working. */
export async function cancelInvitation(
  owner: AdminSession,
  invitationId: string,
): Promise<Done | Refused> {
  const rows = await db
    .update(invitation)
    .set({ status: "canceled" })
    .where(
      and(
        eq(invitation.id, invitationId),
        eq(invitation.organizationId, owner.organizationId),
        eq(invitation.status, "pending"),
      ),
    )
    .returning({ id: invitation.id });
  if (rows.length === 0) return { ok: false, message: "Inbjudan finns inte längre." };
  return { ok: true };
}

async function readInvitation(invitationId: string) {
  const [row] = await db
    .select({
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      email: invitation.email,
      role: invitation.role,
      organizationId: invitation.organizationId,
      orgName: organization.name,
    })
    .from(invitation)
    .innerJoin(organization, eq(organization.id, invitation.organizationId))
    .where(eq(invitation.id, invitationId));
  return row ?? null;
}

/**
 * What the invitation page shows: the org and the address, or why the invitation can't be used.
 * Anyone with the link may ask; the link is the secret, and it is used once.
 */
export async function invitationView(invitationId: string): Promise<
  | {
      readonly ok: true;
      readonly orgName: string;
      readonly email: string;
      readonly role: OrgRole;
    }
  | Refused
> {
  const row = await readInvitation(invitationId);
  const check = checkAcceptInvitation({
    invitation: row,
    now: new Date(),
    hasAccount: row ? await hasAccount(row.email) : false,
  });
  if (!check.ok || !row) return check.ok ? { ok: false, message: "Inbjudan finns inte." } : check;
  return {
    ok: true,
    orgName: row.orgName,
    email: row.email,
    role: row.role === "owner" ? "owner" : "admin",
  };
}

/**
 * Accepts an invitation: makes the account, with the invitation's address, and the membership.
 * The invitation is claimed first, in one step, so the same link can't make two accounts.
 * Returns the address, for signing in.
 */
export async function acceptInvitation(
  invitationId: string,
  values: { readonly name: string; readonly password: string },
): Promise<Done<{ readonly email: string }> | Refused> {
  const row = await readInvitation(invitationId);
  const check = checkAcceptInvitation({
    invitation: row,
    now: new Date(),
    hasAccount: row ? await hasAccount(row.email) : false,
  });
  if (!check.ok) return check;
  if (!row) return { ok: false, message: "Inbjudan finns inte." };

  const claimed = await db
    .update(invitation)
    .set({ status: "accepted" })
    .where(
      and(
        eq(invitation.id, invitationId),
        eq(invitation.status, "pending"),
        gt(invitation.expiresAt, new Date()),
      ),
    )
    .returning({ id: invitation.id });
  if (claimed.length === 0) {
    return { ok: false, message: "Inbjudan har redan använts. Logga in i stället." };
  }

  let userId: string;
  try {
    const created = await createAccount({
      email: row.email,
      name: values.name,
      password: values.password,
      role: "admin",
    });
    userId = created.user.id;
  } catch (error) {
    // Nobody got in: give the invitation back, so it can be tried again.
    await db.update(invitation).set({ status: "pending" }).where(eq(invitation.id, invitationId));
    throw error;
  }
  await addMember({
    userId,
    organizationId: row.organizationId,
    role: row.role === "owner" ? "owner" : "admin",
  });
  return { ok: true, email: row.email };
}

async function membersOf(organizationId: string) {
  return db
    .select({ id: member.id, userId: member.userId, role: member.role })
    .from(member)
    .where(eq(member.organizationId, organizationId));
}

/**
 * Removes someone from the owner's org. They are signed out at once, and can't sign in again: an
 * admin without an org has nothing to do, and their name stays on the work they logged.
 */
export async function removeMember(owner: AdminSession, memberId: string): Promise<Done | Refused> {
  const members = await membersOf(owner.organizationId);
  const check = checkRemoveMember({ members, memberId, actorUserId: owner.id });
  if (!check.ok) return check;
  const target = members.find((row) => row.id === memberId);
  if (!target) return { ok: false, message: "Administratören finns inte." };

  await db
    .delete(member)
    .where(and(eq(member.id, memberId), eq(member.organizationId, owner.organizationId)));
  await db
    .update(user)
    .set({ banned: true, banReason: "Borttagen ur organisationen" })
    .where(eq(user.id, target.userId));
  await db.delete(session).where(eq(session.userId, target.userId));
  return { ok: true };
}

/** Makes someone in the owner's org an owner or an admin. */
export async function changeMemberRole(
  owner: AdminSession,
  memberId: string,
  role: OrgRole,
): Promise<Done | Refused> {
  const members = await membersOf(owner.organizationId);
  const check = checkChangeRole({ members, memberId, role, actorUserId: owner.id });
  if (!check.ok) return check;

  await db
    .update(member)
    .set({ role })
    .where(and(eq(member.id, memberId), eq(member.organizationId, owner.organizationId)));
  return { ok: true };
}
