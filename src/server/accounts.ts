import { auth } from "#/lib/auth.ts";
import type { Role } from "#/lib/roles.ts";

/**
 * Creates a login from a trusted place: a setup script or an admin-only server function.
 *
 * Careful: Better Auth lets `createUser` through when it is called with no `headers` at all, which
 * is what makes the first admin possible. Any code that handles a web request must therefore call
 * `requireAdmin()` first and must never forward the call without checking who is asking.
 *
 * A customer contact must come with the company they belong to. The database refuses one without.
 */
export async function createAccount(input: {
  readonly email: string;
  readonly name: string;
  /** Required for an admin. A customer contact has none: they sign in with a magic link. */
  readonly password?: string;
  readonly role: Role;
  /** The customer company, for a customer contact. */
  readonly customerId?: string;
  /** Runs the platform: may create orgs. Only for an admin, and only from a setup script. */
  readonly platformOwner?: boolean;
}) {
  if (input.platformOwner && input.role !== "admin") {
    throw new Error("Only an admin can run the platform.");
  }
  if (input.role === "admin" && !input.password) throw new Error("An admin needs a password.");

  return auth.api.createUser({
    body: {
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      password: input.password,
      role: input.role,
      // The admin who adds the person vouches for the address, so it counts as verified.
      data: {
        emailVerified: true,
        customerId: input.customerId,
        platformOwner: input.platformOwner === true,
      },
    },
  });
}
