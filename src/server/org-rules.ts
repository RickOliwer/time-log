/**
 * The rules for the people in an org: who can be invited, when an invitation can be accepted, and
 * who can be removed or have their role changed. Pure: callers pass in what they read.
 */
import type { RuleResult } from "./timebank-rules.ts";

/** How long an invitation can be accepted. The same as the organization plugin's setting. */
export const INVITATION_VALID_DAYS = 7;

export function invitationExpiresAt(sentAt: Date): Date {
  return new Date(sentAt.getTime() + INVITATION_VALID_DAYS * 24 * 60 * 60 * 1000);
}

function refuse(message: string): RuleResult {
  return { ok: false, message };
}

/**
 * Only an address without an account can be invited. One account is one person in one place: a
 * customer contact can't also be an admin, and an admin works in one org.
 */
export function checkInvite(input: { readonly hasAccount: boolean }): RuleResult {
  if (input.hasAccount) {
    return refuse("Den här adressen har redan ett konto i Timbank och kan inte bjudas in.");
  }
  return { ok: true };
}

/**
 * An invitation is accepted once, in time, and only while its address has no account. A used
 * invitation is named first: the account it made is most likely the person's own.
 */
export function checkAcceptInvitation(input: {
  readonly invitation: { readonly status: string; readonly expiresAt: Date } | null;
  readonly now: Date;
  readonly hasAccount: boolean;
}): RuleResult {
  const { invitation } = input;
  if (!invitation) return refuse("Inbjudan finns inte. Kontrollera länken.");
  if (invitation.status === "accepted") {
    return refuse("Inbjudan har redan använts. Logga in i stället.");
  }
  if (invitation.status !== "pending") return refuse("Inbjudan har dragits tillbaka.");
  if (input.now.getTime() >= invitation.expiresAt.getTime()) {
    return refuse("Inbjudan har gått ut. Be den som bjöd in dig om en ny.");
  }
  if (input.hasAccount) {
    return refuse("Det finns redan ett konto för den här adressen. Logga in i stället.");
  }
  return { ok: true };
}

interface Member {
  readonly id: string;
  readonly userId: string;
  readonly role: string;
}

function ownersOf(members: readonly Member[]): number {
  return members.filter((member) => member.role === "owner").length;
}

/** An owner removes others, never themselves, and never the org's last owner. */
export function checkRemoveMember(input: {
  readonly members: readonly Member[];
  readonly memberId: string;
  readonly actorUserId: string;
}): RuleResult {
  const target = input.members.find((member) => member.id === input.memberId);
  if (!target) return refuse("Administratören finns inte.");
  if (target.userId === input.actorUserId) return refuse("Du kan inte ta bort dig själv.");
  if (target.role === "owner" && ownersOf(input.members) <= 1) {
    return refuse("Organisationen måste ha minst en ägare.");
  }
  return { ok: true };
}

/** An owner changes others' roles, never their own, and never leaves the org without an owner. */
export function checkChangeRole(input: {
  readonly members: readonly Member[];
  readonly memberId: string;
  readonly role: string;
  readonly actorUserId: string;
}): RuleResult {
  const target = input.members.find((member) => member.id === input.memberId);
  if (!target) return refuse("Administratören finns inte.");
  if (target.userId === input.actorUserId) return refuse("Du kan inte ändra din egen roll.");
  if (target.role === "owner" && input.role !== "owner" && ownersOf(input.members) <= 1) {
    return refuse("Organisationen måste ha minst en ägare.");
  }
  return { ok: true };
}
