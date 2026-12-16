import { expect, test as setup } from "@playwright/test";

import { latestMagicLinkToken, openMagicLink, requestMagicLink } from "./magic-link.ts";
import { ADMIN, CUSTOMER } from "./test-accounts.ts";

/** True when the saved session still works for this person, so signing in again is not needed. */
async function savedSessionWorks(
  playwright: Parameters<Parameters<typeof setup>[2]>[0]["playwright"],
  baseURL: string | undefined,
  account: { email: string; storageState: string },
): Promise<boolean> {
  // `bun run e2e:auth` (FORCE_LOGIN=1) always signs in fresh.
  if (process.env.FORCE_LOGIN) return false;

  const saved = await playwright.request.newContext({
    baseURL,
    storageState: account.storageState,
  });
  const response = await saved.get("/api/auth/get-session").catch(() => null);
  const session = response?.ok() ? ((await response.json()) as unknown) : null;
  await saved.dispose();
  return (session as { user?: { email?: string } } | null)?.user?.email === account.email;
}

// Signing in again on every run would hit the login rate limit, so a saved session that still
// works is reused. Customers' sessions last 6 hours, so this signs in again after that.
setup("sign in as the test admin, with a password", async ({ page, playwright, baseURL }) => {
  setup.skip(!ADMIN.email || !ADMIN.password, "Test users are missing in .env.local");
  if (await savedSessionWorks(playwright, baseURL, ADMIN)) return;

  await page.goto("/login?metod=losenord");
  // The button is disabled until the page has loaded its JavaScript. Typing before that would
  // be wiped when the form takes over.
  const signIn = page.getByRole("button", { name: "Logga in" });
  await expect(signIn).toBeEnabled();
  await page.getByLabel("E-post").fill(ADMIN.email);
  await page.getByLabel("Lösenord").fill(ADMIN.password);
  await signIn.click();

  await expect(page).toHaveURL(ADMIN.home);
  await page.context().storageState({ path: ADMIN.storageState });
});

setup("sign in as the test customer, with a magic link", async ({ page, playwright, baseURL }) => {
  setup.skip(!CUSTOMER.email, "Test users are missing in .env.local");
  if (await savedSessionWorks(playwright, baseURL, CUSTOMER)) return;

  await requestMagicLink(page, CUSTOMER.email);
  await openMagicLink(page, await latestMagicLinkToken(CUSTOMER.email));

  await expect(page).toHaveURL(CUSTOMER.home);
  await page.context().storageState({ path: CUSTOMER.storageState });
});
