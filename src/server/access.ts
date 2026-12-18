import { parseRole, type Role } from "#/lib/roles.ts";

/** A signed-in person, reduced to what the app needs. */
export interface AppSession {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role: Role;
  /** The customer company a customer contact belongs to. Null for admins. */
  readonly customerId: string | null;
  /** Runs the platform: may create orgs. Never a customer contact. */
  readonly platformOwner: boolean;
}

/** An admin's role inside their org. The owner manages the org and its people. */
export const ORG_ROLES = ["owner", "admin"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** An admin and the one org they work in. Everything an admin sees is scoped to it. */
export interface AdminSession extends AppSession {
  readonly role: "admin";
  readonly organizationId: string;
  readonly orgRole: OrgRole;
}

/** A customer contact whose company is known. Everything a customer sees is scoped to it. */
export interface CustomerSession extends AppSession {
  readonly role: "customer";
  readonly customerId: string;
}

export type Access = "admin" | "customer";

/** The user as Better Auth returns it. Only the fields we read. */
interface AuthUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly role?: string | null;
  readonly banned?: boolean | null;
  readonly customerId?: string | null;
  readonly platformOwner?: boolean | null;
}

/**
 * Why access was refused. UNAUTHORIZED means nobody is signed in, FORBIDDEN means somebody is but
 * may not do this.
 */
export class AccessError extends Error {
  readonly code: "UNAUTHORIZED" | "FORBIDDEN";

  constructor(code: "UNAUTHORIZED" | "FORBIDDEN") {
    super(code);
    this.name = "AccessError";
    this.code = code;
  }
}

/**
 * The person behind a Better Auth session, or null when nobody is signed in, the account is
 * banned, or the role is not one we know. An odd account never gets in by accident.
 */
export function toAppSession(user: AuthUser | null | undefined): AppSession | null {
  if (!user || user.banned) return null;

  const role = parseRole(user.role);
  if (!role) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role,
    customerId: user.customerId ? user.customerId : null,
    // Only an admin can run the platform, so a slip in the data can't make a contact one.
    platformOwner: role === "admin" && user.platformOwner === true,
  };
}

export function requireAccess(session: AppSession | null, access: "admin"): AppSession;
export function requireAccess(session: AppSession | null, access: "customer"): CustomerSession;
/**
 * The check behind every protected server function. It throws unless the session may do what
 * `access` asks. A customer is only let in with a company, because the company is what scopes
 * everything they can see.
 */
export function requireAccess(session: AppSession | null, access: Access): AppSession {
  if (!session) throw new AccessError("UNAUTHORIZED");

  if (access === "admin") {
    if (session.role !== "admin") throw new AccessError("FORBIDDEN");
    return session;
  }

  if (session.role !== "customer" || !session.customerId) throw new AccessError("FORBIDDEN");
  return session;
}

/**
 * An admin, with the org they belong to (their membership, or null for none). An admin without
 * an org is refused: there would be nothing to scope what they see by.
 */
export function adminInOrg(
  session: AppSession | null,
  membership: { readonly organizationId: string; readonly role: string } | null,
): AdminSession {
  const signedIn = requireAccess(session, "admin");
  const orgRole = ORG_ROLES.find((role) => role === membership?.role);
  if (!membership || !orgRole || signedIn.role !== "admin") throw new AccessError("FORBIDDEN");
  return { ...signedIn, role: "admin", organizationId: membership.organizationId, orgRole };
}

/** For what only an org's owner may do: invite and remove admins, change the org's settings. */
export function requireOrgOwner(session: AdminSession): AdminSession {
  if (session.orgRole !== "owner") throw new AccessError("FORBIDDEN");
  return session;
}

/** For what only the platform owner may do: create orgs. */
export function requirePlatformOwner(session: AppSession | null): AppSession {
  if (!session) throw new AccessError("UNAUTHORIZED");
  if (!session.platformOwner) throw new AccessError("FORBIDDEN");
  return session;
}

/**
 * Whether a login link may be emailed to this person. Only customer contacts sign in that way:
 * admins use a password. A customer without a company would be refused everywhere anyway, so
 * they get no link either. Someone we don't know ("undefined") gets nothing.
 */
export function canReceiveMagicLink(
  person:
    | { readonly role: unknown; readonly banned: boolean | null; readonly customerId: unknown }
    | undefined,
): boolean {
  if (!person) return false;
  return parseRole(person.role) === "customer" && !person.banned && Boolean(person.customerId);
}
