import { expect, test, type Browser, type Page } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { callServerFn } from "./server-fn.ts";
import { ADMIN, CUSTOMER } from "./test-accounts.ts";
import {
  addAdminRow,
  addInvitationRow,
  adminRecord,
  createCustomerRow,
  deletePeopleAt,
  latestInvitation,
  OTHER_ORG_SLUG,
  testNames,
  TEST_ORG_SLUG,
} from "./test-data.ts";

// The test admin owns "E2E Testorg". Everyone invited here has an address on this domain, so the
// spec removes only its own people.
const DOMAIN = "e2e-inbjudan.test";
const PASSWORD = "ett-langt-testlosenord";
const ORG_FNS = "/src/server/org-admins.fn.ts";

const { uniqueName, cleanup } = testNames("inbjudan");
test.beforeAll(async () => {
  await cleanup();
  await deletePeopleAt(DOMAIN);
});
test.afterAll(async () => {
  await cleanup();
  await deletePeopleAt(DOMAIN);
});
test.use({ storageState: ADMIN.storageState });
// The tests share the test org's list of people.
test.describe.configure({ mode: "serial" });

function address(label: string): string {
  return `${label}-${crypto.randomUUID().slice(0, 8)}@${DOMAIN}`;
}

/** Opens an invitation in a browser of its own, signed in as nobody. */
async function openInvitation(browser: Browser, invitationId: string): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto(`/inbjudan?id=${invitationId}`);
  return page;
}

/** Accepts an invitation in a browser of its own, which is then signed in as the new admin. */
async function join(browser: Browser, invitationId: string, name: string): Promise<Page> {
  const page = await openInvitation(browser, invitationId);
  // The form works once the page has loaded its JavaScript: then the button turns on.
  await expect(page.getByRole("button", { name: "Gå med" })).toBeEnabled();
  await page.getByLabel("Ditt namn").fill(name);
  await page.getByLabel("Lösenord", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Upprepa lösenordet").fill(PASSWORD);
  await page.getByRole("button", { name: "Gå med" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  return page;
}

async function openPeople(page: Page): Promise<void> {
  await page.goto("/admin");
  await page
    .getByRole("navigation", { name: "Huvudmeny" })
    .getByRole("link", { name: "Administratörer" })
    .click();
  await expect(page.getByRole("heading", { name: "Administratörer", level: 1 })).toBeVisible();
}

test("the owner invites an admin, who joins with a name and password and sees only the org", async ({
  page,
  browser,
}) => {
  const errors = watchBrowserErrors(page);
  const email = address("bo");
  const ours = uniqueName("Vår kund");
  const theirs = uniqueName("Deras kund");
  await createCustomerRow(ours);
  await createCustomerRow(theirs, { org: OTHER_ORG_SLUG });

  await openPeople(page);
  await expect(page.getByRole("button", { name: "Skicka inbjudan" })).toBeEnabled();
  await page.getByLabel("E-postadress").fill(email);
  await page.getByRole("button", { name: "Skicka inbjudan" }).click();

  const invited = page.getByRole("row", { name: new RegExp(email) });
  await expect(invited).toContainText("Administratör");
  const invitation = await latestInvitation(email);
  expect(invitation).toMatchObject({ status: "pending", role: "admin" });

  // The invited person opens the emailed link.
  const theirPage = await openInvitation(browser, invitation.id);
  const theirErrors = watchBrowserErrors(theirPage);
  await expect(theirPage.getByText("Gå med i E2E Testorg")).toBeVisible();
  await expect(theirPage.getByText(`Du blir administratör med adressen ${email}`)).toBeVisible();

  // A short password says what is wrong, in Swedish, and nobody joins.
  await expect(theirPage.getByRole("button", { name: "Gå med" })).toBeEnabled();
  await theirPage.getByLabel("Ditt namn").fill("Bo Berg");
  await theirPage.getByLabel("Lösenord", { exact: true }).fill("kort");
  await theirPage.getByRole("button", { name: "Gå med" }).click();
  await expect(theirPage.getByText("Lösenordet måste vara minst 12 tecken")).toBeVisible();
  expect(await adminRecord(email)).toBeNull();

  await theirPage.getByLabel("Lösenord", { exact: true }).fill(PASSWORD);
  await theirPage.getByLabel("Upprepa lösenordet").fill(PASSWORD);
  await theirPage.getByRole("button", { name: "Gå med" }).click();

  // Signed in, in the org's admin area, with the org's customers and no one else's.
  await expect(theirPage).toHaveURL(/\/admin$/);
  await expect(theirPage.getByRole("heading", { name: "Kunder" })).toBeVisible();
  await expect(theirPage.getByText("Bo Berg")).toBeVisible();
  await expect(theirPage.getByRole("link", { name: ours })).toBeVisible();
  await expect(theirPage.getByText(theirs)).toHaveCount(0);
  expect(await adminRecord(email)).toMatchObject({
    role: "admin",
    slug: TEST_ORG_SLUG,
    banned: false,
  });

  // The owner now sees them in the org, and the invitation is answered.
  await page.reload();
  await expect(page.getByRole("row", { name: /Bo Berg/ })).toContainText("Administratör");
  await expect(page.getByRole("row", { name: new RegExp(email) })).toHaveCount(1);
  expect(errors).toEqual([]);
  expect(theirErrors).toEqual([]);
});

test("an invitation works once", async ({ browser }) => {
  const id = await addInvitationRow(address("en-gang"), TEST_ORG_SLUG);
  await join(browser, id, "Första Gången");

  const again = await openInvitation(browser, id);

  await expect(again.getByRole("alert")).toContainText(
    "Inbjudan har redan använts. Logga in i stället.",
  );
  await expect(again.getByRole("button", { name: "Gå med" })).toHaveCount(0);
});

test("an expired, withdrawn or unknown invitation says why it can't be used", async ({
  page,
  browser,
}) => {
  const expired = await addInvitationRow(address("gammal"), TEST_ORG_SLUG, {
    expiresInMinutes: -1,
  });
  await expect((await openInvitation(browser, expired)).getByRole("alert")).toContainText(
    "Inbjudan har gått ut. Be den som bjöd in dig om en ny.",
  );

  // The owner withdraws one.
  const email = address("ångrad");
  const withdrawn = await addInvitationRow(email, TEST_ORG_SLUG);
  await openPeople(page);
  const row = page.getByRole("row", { name: new RegExp(email) });
  await row.getByRole("button", { name: "Dra tillbaka" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Dra tillbaka" }).click();
  // Closed again: the server said yes. A refusal would show in the dialog, which stays open.
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);
  await expect((await openInvitation(browser, withdrawn)).getByRole("alert")).toContainText(
    "Inbjudan har dragits tillbaka.",
  );

  await expect(
    (await openInvitation(browser, "no-such-invitation")).getByRole("alert"),
  ).toContainText("Inbjudan finns inte. Kontrollera länken.");
});

test("an address that already has an account can't be invited", async ({ page }) => {
  await openPeople(page);
  await expect(page.getByRole("button", { name: "Skicka inbjudan" })).toBeEnabled();

  await page.getByLabel("E-postadress").fill(CUSTOMER.email);
  await page.getByRole("button", { name: "Skicka inbjudan" }).click();

  await expect(
    page.getByText("Den här adressen har redan ett konto i Timbank och kan inte bjudas in."),
  ).toBeVisible();
});

test("an admin who is not the owner sees the people, but can't invite or remove, not even by calling the server", async ({
  browser,
}) => {
  const id = await addInvitationRow(address("vanlig"), TEST_ORG_SLUG);
  const admin = await join(browser, id, "Vanlig Admin");
  await openPeople(admin);

  await expect(admin.getByRole("row", { name: /Testadmin/ })).toContainText("Ägare");
  await expect(admin.getByText("Bjud in en administratör")).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "Ta bort" })).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "Dra tillbaka" })).toHaveCount(0);

  const sneaky = address("smyg");
  for (const [fn, data] of [
    ["inviteAdminFn", { email: sneaky, role: "owner" }],
    ["removeMemberFn", { memberId: "anyone" }],
    ["changeMemberRoleFn", { memberId: "anyone", role: "owner" }],
    ["cancelInvitationFn", { invitationId: "any" }],
    ["resendInvitationFn", { invitationId: "any" }],
  ] as const) {
    const outcome = await callServerFn(admin, ORG_FNS, fn, data);
    expect(outcome.detail, fn).toContain("FORBIDDEN");
  }
  await expect(latestInvitation(sneaky)).rejects.toThrow("No invitation");
});

test("the owner makes an admin an owner", async ({ page, browser }) => {
  const id = await addInvitationRow(address("befordrad"), TEST_ORG_SLUG);
  await join(browser, id, "Befordrad Admin");

  await openPeople(page);
  const row = page.getByRole("row", { name: /Befordrad Admin/ });
  await row.getByRole("button", { name: "Gör till ägare" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Gör till ägare" }).click();
  // Closed again: the server said yes. A refusal would show in the dialog, which stays open.
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  await expect(row).toContainText("Ägare");
  // The owner's own row has no buttons: they can't demote or remove themselves.
  const mine = page.getByRole("row", { name: /Testadmin \(du\)/ });
  await expect(mine.getByRole("button")).toHaveCount(0);
});

test("the owner removes an admin, who is signed out at once and can't sign in again", async ({
  page,
  browser,
}) => {
  const email = address("borttagen");
  const id = await addInvitationRow(email, TEST_ORG_SLUG);
  const removed = await join(browser, id, "Borttagen Admin");

  await openPeople(page);
  const row = page.getByRole("row", { name: /Borttagen Admin/ });
  await row.getByRole("button", { name: "Ta bort" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Ta bort" }).click();
  // Closed again: the server said yes. A refusal would show in the dialog, which stays open.
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(row).toHaveCount(0);
  expect(await adminRecord(email)).toMatchObject({ banned: true, role: null, sessions: 0 });

  // Their open page no longer gets in.
  await removed.goto("/admin");
  await expect(removed).toHaveURL(/\/login/);

  await removed.goto("/login?metod=losenord");
  await removed.getByLabel("E-post").fill(email);
  await removed.getByLabel("Lösenord").fill(PASSWORD);
  await removed.getByRole("button", { name: "Logga in" }).click();
  await expect(removed.getByText("Fel e-postadress eller lösenord.")).toBeVisible();
  await expect(removed).toHaveURL(/\/login/);
});

test("the owner can't see or touch another org's people or invitations", async ({ page }) => {
  const theirAdmin = address("annan-admin");
  const theirMember = await addAdminRow(theirAdmin, OTHER_ORG_SLUG);
  const theirInvite = address("annan-inbjuden");
  const theirInvitation = await addInvitationRow(theirInvite, OTHER_ORG_SLUG);

  await openPeople(page);
  await expect(page.getByText(theirAdmin)).toHaveCount(0);
  await expect(page.getByText(theirInvite)).toHaveCount(0);

  const refused = [
    ["removeMemberFn", { memberId: theirMember }, "Administratören finns inte."],
    ["changeMemberRoleFn", { memberId: theirMember, role: "owner" }, "Administratören finns inte."],
    ["cancelInvitationFn", { invitationId: theirInvitation }, "Inbjudan finns inte längre."],
    ["resendInvitationFn", { invitationId: theirInvitation }, "Inbjudan finns inte längre."],
  ] as const;
  for (const [fn, data, message] of refused) {
    const outcome = await callServerFn(page, ORG_FNS, fn, data);
    expect(outcome.detail, fn).toContain(message);
  }

  expect(await adminRecord(theirAdmin)).toMatchObject({
    role: "admin",
    slug: OTHER_ORG_SLUG,
    banned: false,
  });
  expect(await latestInvitation(theirInvite)).toMatchObject({ status: "pending" });
});
