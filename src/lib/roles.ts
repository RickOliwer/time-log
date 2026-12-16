/** Who can sign in. Admins run the business, customers see only their own timbank. */
export const ROLES = ["admin", "customer"] as const;

export type Role = (typeof ROLES)[number];

/** The role, or null for anything else, so an unknown or empty role never gets in by accident. */
export function parseRole(value: unknown): Role | null {
  return ROLES.find((role) => role === value) ?? null;
}

/** Where each role lands after signing in. */
export function homePathFor(role: Role): string {
  return role === "admin" ? "/admin" : "/portal";
}
