import { describe, expect, it } from "vite-plus/test";

import { createInvoiceSchema, invoiceSchema, previewInvoiceSchema } from "./invoice.ts";

describe("invoiceSchema", () => {
  it("takes a date and no invoice number, stored as null", () => {
    expect(invoiceSchema.parse({ through: "2026-03-01", invoiceRef: "" })).toEqual({
      through: "2026-03-01",
      invoiceRef: null,
    });
  });

  it("trims the invoice number", () => {
    expect(invoiceSchema.parse({ through: "2026-03-01", invoiceRef: "  F-1042 " }).invoiceRef).toBe(
      "F-1042",
    );
  });

  it("allows 60 characters and refuses 61", () => {
    expect(
      invoiceSchema.safeParse({ through: "2026-03-01", invoiceRef: "a".repeat(60) }).success,
    ).toBe(true);
    const long = invoiceSchema.safeParse({ through: "2026-03-01", invoiceRef: "a".repeat(61) });
    expect(long.success).toBe(false);
    expect(long.error?.issues[0]?.message).toBe("Fakturanumret får vara högst 60 tecken");
  });

  it.each(["", "2026-02-30", "igår", "2026-3-1", "2026-13-01"])("refuses %j as a date", (value) => {
    const result = invoiceSchema.safeParse({ through: value, invoiceRef: "" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Ange ett giltigt datum");
  });
});

describe("the server input", () => {
  it("needs a customer id for a preview and for creating", () => {
    expect(previewInvoiceSchema.safeParse({ customerId: "", through: "2026-03-01" }).success).toBe(
      false,
    );
    expect(
      createInvoiceSchema.safeParse({
        customerId: "",
        invoice: { through: "2026-03-01", invoiceRef: "" },
      }).success,
    ).toBe(false);
    expect(
      previewInvoiceSchema.safeParse({ customerId: "c1", through: "2026-03-01" }).success,
    ).toBe(true);
  });
});
