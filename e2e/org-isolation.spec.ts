import { expect, test, type Page } from "@playwright/test";

import { ADMIN } from "./test-accounts.ts";
import {
  addBankRow,
  addContactRow,
  addInvoiceRow,
  addWorkRow,
  createCustomerRow,
  customerSnapshot,
  invoiceRecords,
  OTHER_ORG_SLUG,
  testNames,
} from "./test-data.ts";

// The test admin works in the org "E2E Testorg". These tests give another business, "E2E Annan
// org", a customer with a timbank, work, an invoice and a contact, and then try every way an
// admin could reach them: the pages, the CSV download, and every server function, called straight
// from the browser the way a curious admin could from its console.

const { uniqueName, cleanup } = testNames("orgisolering");
test.beforeAll(cleanup);
test.afterAll(cleanup);
test.use({ storageState: ADMIN.storageState });

interface Company {
  readonly customerId: string;
  readonly bankId: string;
  readonly entryId: string;
  readonly invoiceId: string;
  readonly name: string;
}

async function company(label: string, org?: string): Promise<Company> {
  const name = uniqueName(label);
  const customerId = await createCustomerRow(name, { orgNr: "556000-0000", org });
  const bankId = await addBankRow(customerId, 10, "2026-01-01", 12_500);
  const entryId = await addWorkRow(customerId, "2026-01-10", 12, {
    description: `${label}: hemligt arbete`,
  });
  // 12 h of work on a 10 h timbank: the 2 h over are invoiced.
  await addInvoiceRow(customerId, 2, "2026-01-15");
  const [invoice] = await invoiceRecords(customerId);
  if (!invoice) throw new Error("no invoice");
  await addContactRow(customerId, `${label} kontakt`, `${crypto.randomUUID()}@kund.test`);
  return { customerId, bankId, entryId, invoiceId: invoice.id, name };
}

interface Outcome {
  readonly notFound: boolean;
  readonly detail: string;
}

/**
 * Calls one of the app's server functions from inside the signed-in page, as the app itself does:
 * the dev server hands out the same client module the pages use.
 */
function callServerFn(page: Page, file: string, fn: string, data: unknown): Promise<Outcome> {
  return page.evaluate(
    async ({ file, fn, data }) => {
      const module = (await import(/* @vite-ignore */ file)) as Record<
        string,
        (input: { data: unknown }) => Promise<unknown>
      >;
      const serverFn = module[fn];
      if (!serverFn) return { notFound: false, detail: `no server function ${fn} in ${file}` };
      try {
        return { notFound: false, detail: JSON.stringify(await serverFn({ data })) };
      } catch (error) {
        const notFound =
          typeof error === "object" &&
          error !== null &&
          "isNotFound" in error &&
          error.isNotFound === true;
        return { notFound, detail: `threw ${JSON.stringify(error) ?? String(error)}` };
      }
    },
    { file, fn, data },
  );
}

test.describe("an admin and another org's customer", () => {
  // One pair of companies for all the tests; the last one changes the admin's own customer.
  test.describe.configure({ mode: "serial" });
  let ours: Company;
  let theirs: Company;

  test.beforeAll(async () => {
    ours = await company("Vår kund");
    theirs = await company("Deras kund", OTHER_ORG_SLUG);
  });

  test("the customer list shows only the admin's own org", async ({ page }) => {
    await page.goto("/admin");

    await expect(page.getByRole("link", { name: ours.name })).toBeVisible();
    await expect(page.getByText(theirs.name)).toHaveCount(0);
  });

  test("every page of another org's customer is not found, and shows nothing of it", async ({
    page,
  }) => {
    const base = `/admin/kunder/${theirs.customerId}`;
    for (const path of [
      base,
      `${base}/timbanker/ny`,
      `${base}/timbanker/${theirs.bankId}`,
      `${base}/tid/ny`,
      `${base}/tid/${theirs.entryId}`,
      `${base}/fakturor/ny`,
      `${base}/fakturor/${theirs.invoiceId}`,
      `${base}/kontakter/ny`,
      `${base}/manadstimbank`,
    ]) {
      await page.goto(path);

      await expect(page.getByRole("heading", { name: "Hittades inte" }), path).toBeVisible();
      const text = await page.locator("body").innerText();
      expect(text, path).not.toContain("Deras kund");
      expect(text, path).not.toContain("hemligt arbete");
    }
  });

  test("the CSV of another org's invoice is not found, while the admin's own downloads", async ({
    request,
  }) => {
    const own = await request.get(`/api/fakturor/${ours.customerId}/${ours.invoiceId}/csv`);
    const other = await request.get(`/api/fakturor/${theirs.customerId}/${theirs.invoiceId}/csv`);

    expect(own.status()).toBe(200);
    expect(other.status()).toBe(404);
    expect(await other.text()).toBe("");
  });

  test("every server function says not found for another org's customer, and changes nothing", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/admin");
    const before = await customerSnapshot(theirs.customerId);

    const customers = "/src/server/customers.fn.ts";
    const contacts = "/src/server/contacts.fn.ts";
    const invoices = "/src/server/invoices.fn.ts";
    const entries = "/src/server/time-entries.fn.ts";
    const entry = { workDate: "2026-01-20", hours: "1", minutes: "0", description: "Försök" };

    // Each call is made with the same data for both customers. The admin's own customer shows the
    // call itself works (and is not just refused for a bad payload); the other org's must be
    // "not found".
    const calls: readonly [file: string, fn: string, data: (c: Company) => unknown][] = [
      [customers, "getCustomer", (c) => ({ customerId: c.customerId })],
      [
        customers,
        "updateCustomerFn",
        (c) => ({
          customerId: c.customerId,
          name: "Övertagen AB",
          orgNr: "",
          hourlyRateSek: "1",
          lowBalanceThresholdHours: "0",
          alertContacts: true,
        }),
      ],
      [
        customers,
        "addTimebankFn",
        (c) => ({
          customerId: c.customerId,
          hours: "99",
          priceSek: "0",
          purchasedAt: "2026-02-01",
          note: "",
        }),
      ],
      [
        customers,
        "updateTimebankFn",
        (c) => ({
          customerId: c.customerId,
          timebankId: c.bankId,
          hours: "999",
          priceSek: "0",
          purchasedAt: "2026-01-01",
          note: "",
        }),
      ],
      [customers, "deleteTimebankFn", (c) => ({ customerId: c.customerId, timebankId: c.bankId })],
      [
        customers,
        "setMonthlyTimebankFn",
        (c) => ({ customerId: c.customerId, hours: "30", priceSek: "1", fromMonth: "2026-03" }),
      ],
      [customers, "stopMonthlyTimebankFn", (c) => ({ customerId: c.customerId })],
      [contacts, "listContactsFn", (c) => ({ customerId: c.customerId })],
      [
        contacts,
        "addContactFn",
        (c) => ({
          customerId: c.customerId,
          contact: { name: "Inkräktare", email: `${crypto.randomUUID()}@kund.test` },
        }),
      ],
      [contacts, "removeContactFn", (c) => ({ customerId: c.customerId, contactId: "none" })],
      [invoices, "listInvoicesFn", (c) => ({ customerId: c.customerId })],
      [invoices, "previewInvoiceFn", (c) => ({ customerId: c.customerId, through: "2026-01-31" })],
      [
        invoices,
        "createInvoiceFn",
        (c) => ({ customerId: c.customerId, invoice: { through: "2026-01-31", invoiceRef: "" } }),
      ],
      [
        invoices,
        "getInvoiceBasisFn",
        (c) => ({ customerId: c.customerId, invoiceId: c.invoiceId }),
      ],
      [
        invoices,
        "updateInvoiceRefFn",
        (c) => ({
          customerId: c.customerId,
          invoiceId: c.invoiceId,
          invoice: { invoiceRef: "STULEN-1" },
        }),
      ],
      [
        invoices,
        "sendInvoiceBasisFn",
        (c) => ({ customerId: c.customerId, invoiceId: c.invoiceId }),
      ],
      [entries, "addTimeEntryFn", (c) => ({ customerId: c.customerId, entry })],
      [
        entries,
        "updateTimeEntryFn",
        (c) => ({ customerId: c.customerId, entryId: c.entryId, entry }),
      ],
      [entries, "deleteTimeEntryFn", (c) => ({ customerId: c.customerId, entryId: c.entryId })],
    ];

    for (const [file, fn, data] of calls) {
      const own = await callServerFn(page, file, fn, data(ours));
      const other = await callServerFn(page, file, fn, data(theirs));

      expect(own.notFound, `${fn} on the admin's own customer: ${own.detail}`).toBe(false);
      expect(own.detail, `${fn} on the admin's own customer`).not.toMatch(/^no server function/);
      expect(other.notFound, `${fn} on another org's customer: ${other.detail}`).toBe(true);
    }

    expect(await customerSnapshot(theirs.customerId)).toEqual(before);
  });
});
