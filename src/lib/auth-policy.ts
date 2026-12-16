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
