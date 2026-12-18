/** Password rules. Used by the auth config and by the script that creates the first admin. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

/** What is wrong with a password, in Swedish, or null when it is fine. */
export function passwordPolicyError(password: unknown): string | null {
  if (typeof password !== "string") return "Ange ett lösenord";
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Lösenordet måste vara minst ${PASSWORD_MIN_LENGTH} tecken`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Lösenordet får vara högst ${PASSWORD_MAX_LENGTH} tecken`;
  }
  return null;
}

/** Admin endpoints that set a password, and the body field that holds it. */
const ADMIN_PASSWORD_FIELDS: Readonly<Record<string, string>> = {
  "/admin/create-user": "password",
  "/admin/set-user-password": "newPassword",
};

/**
 * What is wrong with the password an admin endpoint was given, or null. The admin plugin sets
 * passwords without applying `minPasswordLength`, so every request that sets one is checked here.
 */
export function adminPasswordProblem(path: string, body: unknown): string | null {
  const field = ADMIN_PASSWORD_FIELDS[path];
  if (!field) return null;

  const values = (body ?? {}) as Record<string, unknown>;

  // A customer contact has no password: they sign in with a link. Only that one case may leave it
  // out, and only when the role is named, so a request that leaves the role to a default still
  // needs a password. A password that is given is always checked.
  const customerWithoutPassword =
    path === "/admin/create-user" && values.role === "customer" && values[field] == null;
  if (customerWithoutPassword) return null;

  return passwordPolicyError(values[field]);
}

/** The Better Auth plugins whose endpoints only our own server code may call. */
const SERVER_ONLY_PREFIXES = ["/admin", "/organization"] as const;

/**
 * Whether a Better Auth path is for our server code only, and refused when a browser asks. The
 * admin plugin can list and change every user in every org, and the organization plugin's own
 * rules are not ours (only an org's owner invites; the last owner can't leave). The pages use
 * our server functions, which check who is asking, and those call `auth.api` directly.
 */
export function isServerOnlyAuthPath(path: string): boolean {
  return SERVER_ONLY_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
