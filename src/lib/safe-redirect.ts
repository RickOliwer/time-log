import { homePathFor, type Role } from "./roles.ts";

/**
 * After login the person goes back to the page they asked for. The address comes from the URL, so
 * it must never send them to another site, or into the other role's pages. Only paths inside the
 * role's own area (`/admin` for admins, `/portal` for customers) are allowed.
 */
export function safeRedirectPath(input: unknown, role: Role): string {
  const home = homePathFor(role);
  if (typeof input !== "string") return home;

  const path = input.trim();
  const insideArea = path === home || path.startsWith(`${home}/`) || path.startsWith(`${home}?`);
  const looksUnsafe =
    hasBackslashOrControlCharacter(path) || path.includes("//") || path.includes("..");

  return insideArea && !looksUnsafe ? path : home;
}

function hasBackslashOrControlCharacter(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    if (text.charCodeAt(index) < 32 || text[index] === "\\") return true;
  }
  return false;
}
