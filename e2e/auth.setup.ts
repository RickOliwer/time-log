import { expect, test as setup } from "@playwright/test";

import { ADMIN, CUSTOMER } from "./test-accounts.ts";

for (const account of [ADMIN, CUSTOMER]) {
  setup(`sign in as the test ${account.role}`, async ({ page, playwright, baseURL }) => {
    setup.skip(!account.email || !account.password, "Test users are missing in .env.local");

    // A saved session that still works is reused. Signing in again on every run would hit the
    // login rate limit. `bun run e2e:auth` (FORCE_LOGIN=1) always signs in fresh.
    if (!process.env.FORCE_LOGIN) {
      const saved = await playwright.request.newContext({
        baseURL,
        storageState: account.storageState,
      });
      const response = await saved.get("/api/auth/get-session").catch(() => null);
      const session = response?.ok() ? ((await response.json()) as unknown) : null;
      await saved.dispose();
      const signedInAs = (session as { user?: { email?: string } } | null)?.user?.email;
      if (signedInAs === account.email) return;
    }

    await page.goto("/login");
    // The button is disabled until the page has loaded its JavaScript. Typing before that would
    // be wiped when the form takes over.
    const signIn = page.getByRole("button", { name: "Logga in" });
    await expect(signIn).toBeEnabled();
    await page.getByLabel("E-post").fill(account.email);
    await page.getByLabel("Lösenord").fill(account.password);
    await signIn.click();

    await expect(page).toHaveURL(account.home);
    await page.context().storageState({ path: account.storageState });
  });
}
