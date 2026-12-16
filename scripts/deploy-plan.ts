/**
 * What a Vercel build should do, decided from the environment alone. Pure, so it is tested
 * without Vercel: `vercel-build.ts` runs it.
 *
 * Only a production build on Vercel migrates the database. A preview, a development build or a
 * build on your own machine only builds. Before a production build anything is migrated, the
 * environment is checked, and a production build with a problem is stopped. Messages name the
 * variable, never its value.
 */

type Env = Readonly<Record<string, string | undefined>>;

export type DeployPlan =
  | { readonly kind: "build-only"; readonly reason: string }
  | { readonly kind: "production"; readonly problems: readonly string[] };

const MIN_SECRET_LENGTH = 32;

function isSet(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== "";
}

function hostOf(value: string): string | null {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

export function deployPlan(env: Env): DeployPlan {
  if (env.VERCEL !== "1") {
    return { kind: "build-only", reason: "Not on Vercel: building only, no migrations." };
  }
  if (env.VERCEL_ENV !== "production") {
    return {
      kind: "build-only",
      reason: `A ${env.VERCEL_ENV ?? "unknown"} build: building only. Only production migrates.`,
    };
  }
  return { kind: "production", problems: productionProblems(env) };
}

/** Everything that would make a production deploy unsafe or broken. Empty means good to go. */
export function productionProblems(env: Env): string[] {
  const problems: string[] = [];

  if (!isSet(env.DATABASE_URL)) problems.push("DATABASE_URL is not set.");

  // drizzle.config.ts reads the direct address under either name.
  const direct = isSet(env.DATABASE_URL_UNPOOLED)
    ? env.DATABASE_URL_UNPOOLED
    : env.POSTGRES_URL_NON_POOLING;
  if (!isSet(direct)) {
    problems.push(
      "DATABASE_URL_UNPOOLED is not set. Migrations need the direct (unpooled) Neon address.",
    );
  } else if (hostOf(direct)?.includes("-pooler")) {
    problems.push(
      "DATABASE_URL_UNPOOLED is the pooled address. Migrations need the direct one (pooling off).",
    );
  }

  if (!isSet(env.BETTER_AUTH_SECRET)) {
    problems.push("BETTER_AUTH_SECRET is not set.");
  } else if (env.BETTER_AUTH_SECRET.trim().length < MIN_SECRET_LENGTH) {
    problems.push(
      `BETTER_AUTH_SECRET is shorter than ${MIN_SECRET_LENGTH} characters. Make one with: openssl rand -base64 32`,
    );
  }

  if (!isSet(env.BETTER_AUTH_URL)) {
    problems.push("BETTER_AUTH_URL is not set. It is the site's address, like https://example.se");
  } else {
    let url: URL | null = null;
    try {
      url = new URL(env.BETTER_AUTH_URL);
    } catch {
      problems.push("BETTER_AUTH_URL is not an address. It should look like https://example.se");
    }
    if (url && url.protocol !== "https:") {
      problems.push("BETTER_AUTH_URL must start with https:// in production.");
    }
    if (url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      problems.push("BETTER_AUTH_URL points at localhost. Use the site's real address.");
    }
  }

  // Without a key, emails would fail in production (login links included).
  if (!isSet(env.SENDGRID_API_KEY)) problems.push("SENDGRID_API_KEY is not set.");

  // The browser-test accounts belong to the dev database only.
  for (const name of [
    "ALLOW_TEST_SEED",
    "TEST_ADMIN_EMAIL",
    "TEST_ADMIN_PASSWORD",
    "TEST_CUSTOMER_EMAIL",
  ]) {
    if (isSet(env[name])) {
      problems.push(`${name} is set. Test accounts are for the dev database only: remove it.`);
    }
  }

  return problems;
}
