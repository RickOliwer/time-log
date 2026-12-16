export type TargetCheck =
  | { readonly ok: true; readonly host: string }
  | { readonly ok: false; readonly message: string };

/** A Neon host without the "-pooler" part, so a pooled and a direct address compare equal. */
export function baseHost(host: string): string {
  return host.replace("-pooler", "");
}

/**
 * Checks a connection string before a script uses it on the production database. It must be a
 * Postgres address, it must not be the dev database, and a migration must use the direct address
 * (the pooled one goes through pgbouncer, which migrations can't use).
 */
export function checkProductionTarget(
  raw: string,
  devHosts: readonly string[],
  needs: "direct" | "any",
): TargetCheck {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return {
      ok: false,
      message:
        "That is not a connection string. Paste only the part that starts with postgresql://",
    };
  }

  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    return { ok: false, message: "That is not a Postgres connection string." };
  }
  if (!url.password) return { ok: false, message: "The connection string has no password in it." };

  const host = url.hostname;
  if (devHosts.map(baseHost).includes(baseHost(host))) {
    return { ok: false, message: `${baseHost(host)} is the dev database, not production.` };
  }
  if (needs === "direct" && host.includes("-pooler")) {
    return {
      ok: false,
      message:
        "That is the pooled string. Migrations need the direct one: turn Connection pooling off in Neon.",
    };
  }
  return { ok: true, host };
}
