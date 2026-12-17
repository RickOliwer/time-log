import { describe, expect, it } from "vite-plus/test";

import { basisProblem, invoiceBasisEmail, type InvoiceBasis } from "./invoice-basis.ts";

const basis: InvoiceBasis = {
  company: "Kund & Co AB",
  orgNr: "556677-8899",
  invoicedThrough: "2026-02-28",
  invoiceRef: null,
  rateSek: 1250,
  minutes: 17 * 60 + 20,
  amountSek: 21_667,
  lines: [
    {
      entryId: "e1",
      workDate: "2026-02-01",
      description: "Stor leverans",
      overtimeMinutes: 16 * 60 + 10,
    },
    {
      entryId: "e2",
      workDate: "2026-02-20",
      description: "Möte\nom <b>nästa</b> steg",
      overtimeMinutes: 70,
    },
  ],
};

describe("invoiceBasisEmail", () => {
  const email = invoiceBasisEmail(basis);

  it("names the customer and the period in the subject", () => {
    expect(email.subject).toBe("Fakturaunderlag: Kund & Co AB, övertid till och med 2026-02-28");
  });

  it("has what the invoice needs: company, organisation number, rate and amount ex moms", () => {
    expect(email.text).toContain("Kund: Kund & Co AB");
    expect(email.text).toContain("Organisationsnummer: 556677-8899");
    expect(email.text).toContain("Övertid till och med: 2026-02-28");
    expect(email.text).toMatch(/Timpris: 1\s250 kr exkl\. moms/);
    expect(email.text).toMatch(/Att fakturera: 21\s667 kr exkl\. moms/);
  });

  it("says it is overtime outside the timbank, with the total time", () => {
    expect(email.text).toContain("arbete utöver den timbank de har köpt");
    expect(email.text).toContain("Summa övertid: 17 h 20 min");
  });

  it("lists every piece of overtime with its date, description and time, one per line", () => {
    expect(email.text).toContain("2026-02-01  Stor leverans  16 h 10 min");
    expect(email.text).toContain("2026-02-20  Möte om <b>nästa</b> steg  1 h 10 min");
  });

  it("leaves the invoice number out when there is none, and shows it when there is", () => {
    expect(email.text).not.toContain("Fakturanummer");
    expect(invoiceBasisEmail({ ...basis, invoiceRef: "F-1042" }).text).toContain(
      "Fakturanummer: F-1042",
    );
  });

  it("escapes what was typed in the html version", () => {
    expect(email.html).toContain("Kund &amp; Co AB");
    expect(email.html).toContain("&lt;b&gt;nästa&lt;/b&gt;");
    expect(email.html).not.toContain("<b>");
  });
});

describe("basisProblem", () => {
  it("lets a basis with an organisation number be sent", () => {
    expect(basisProblem(basis)).toBeNull();
  });

  it.each([null, ""])("refuses one without an organisation number (%j)", (orgNr) => {
    expect(basisProblem({ ...basis, orgNr })).toContain("saknar organisationsnummer");
  });
});
