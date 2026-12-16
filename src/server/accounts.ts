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
  readonly password: string;
  readonly role: Role;
  /** The customer company, for a customer contact. */
  readonly customerId?: string;
  /**
   * True for an invitation: the person has not chosen a password yet, so the account starts as
   * "invited" until they do. Otherwise whoever sets the password is the person, so it is active.
   */
  readonly invited?: boolean;
}) {
  return auth.api.createUser({
    body: {
      email: input.email.trim().toLowerCase(),
      name: input.name.trim(),
      password: input.password,
      role: input.role,
      data: { emailVerified: !input.invited, customerId: input.customerId },
    },
  });
}
