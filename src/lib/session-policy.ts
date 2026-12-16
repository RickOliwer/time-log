import { parseRole, type Role } from "#/lib/roles.ts";

/** How long a magic link works. Short, because anyone who opens it is signed in. */
export const MAGIC_LINK_VALID_MINUTES = 15;

/** How long a customer stays signed in. Fixed: using the app does not extend it. */
export const CUSTOMER_SESSION_HOURS = 6;

/** How long an admin stays signed in. */
export const ADMIN_SESSION_DAYS = 7;

const HOUR_MS = 60 * 60 * 1000;

/**
 * When a session that starts at `now` ends. A role we don't know gets the shortest time, so a
 * mistake here can only sign someone out early, never keep them in for longer.
 */
export function sessionExpiresAt(role: unknown, now: Date): Date {
  const hours =
    parseRole(role) === ("admin" satisfies Role) ? ADMIN_SESSION_DAYS * 24 : CUSTOMER_SESSION_HOURS;
  return new Date(now.getTime() + hours * HOUR_MS);
}
