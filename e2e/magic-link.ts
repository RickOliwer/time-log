import { neon } from "@neondatabase/serverless";
import { expect, type Page } from "@playwright/test";

import "./test-accounts.ts"; // loads .env.local

const PREFIX = "magic-link:";

/** The dev database. In a test the email can't be read, so the link's token is read from here. */
function sql() {
  return neon(process.env.DATABASE_URL ?? "");
}

/** The token in the newest login link asked for by this address, as the email would carry it. */
export async function latestMagicLinkToken(email: string): Promise<string> {
  const rows = await sql()`
    select identifier from verification
    where identifier like ${PREFIX + "%"} and value::jsonb ->> 'email' = ${email}
    order by created_at desc limit 1`;
  const identifier = (rows[0] as { identifier?: string } | undefined)?.identifier;
  if (!identifier) throw new Error(`No login link has been asked for by ${email}`);
  return identifier.slice(PREFIX.length);
}

/**
 * Adds a login link for this address that ran out a minute ago, and returns its token. Faster than
 * waiting 15 minutes, and it does not use up one of the few link requests allowed per minute.
 */
export async function insertExpiredMagicLink(email: string): Promise<string> {
  const token = `expired-${crypto.randomUUID()}`;
  await sql()`insert into verification (id, identifier, value, expires_at, created_at, updated_at)
    values (${crypto.randomUUID()}, ${PREFIX + token},
      ${JSON.stringify({ type: "magic-link", email })},
      now() - interval '1 minute', now(), now())`;
  return token;
}

/**
 * Adds a login link for this address that is valid for 15 minutes, and returns its token. For a
 * test that is about what happens after signing in, so it does not use up one of the few link
 * requests allowed per minute. Asking for a link has its own tests.
 */
export async function insertValidMagicLink(email: string): Promise<string> {
  const token = `valid-${crypto.randomUUID()}`;
  await sql()`insert into verification (id, identifier, value, expires_at, created_at, updated_at)
    values (${crypto.randomUUID()}, ${PREFIX + token},
      ${JSON.stringify({ type: "magic-link", email })},
      now() + interval '15 minutes', now(), now())`;
  return token;
}

/** How many hours the newest session of this person lasts from the moment it was created. */
export async function newestSessionHours(email: string): Promise<number> {
  const rows = await sql()`
    select extract(epoch from (s.expires_at - s.created_at)) / 3600 as hours
    from session s join "user" u on u.id = s.user_id
    where u.email = ${email} order by s.created_at desc limit 1`;
  return Number((rows[0] as { hours: string | number } | undefined)?.hours);
}

/** Asks for a login link on the real login page. Resolves when the page says it was sent. */
export async function requestMagicLink(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  const send = page.getByRole("button", { name: "Skicka inloggningslänk" });
  await expect(send).toBeEnabled();
  await page.getByLabel("E-post").fill(email);
  await send.click();
  await expect(page.getByText("Om adressen hör till en kund har vi skickat")).toBeVisible();
}

/** Opens the link from the email and clicks "Logga in", like the person would. */
export async function openMagicLink(page: Page, token: string): Promise<void> {
  await page.goto(`/logga-in-med-lank?token=${encodeURIComponent(token)}`);
  const signIn = page.getByRole("button", { name: "Logga in" });
  await expect(signIn).toBeEnabled();
  await signIn.click();
}
