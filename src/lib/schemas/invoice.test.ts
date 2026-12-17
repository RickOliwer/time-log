import { describe, expect, it } from "vite-plus/test";

import {
  createInvoiceSchema,
  invoiceIdSchema,
  invoiceRefSchema,
  invoiceSchema,
  previewInvoiceSchema,
  updateInvoiceRefSchema,
} from "./invoice.ts";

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

describe("changing the invoice number afterwards", () => {
  it("keeps a number, trimmed, and stores an empty one as none", () => {
    expect(invoiceRefSchema.parse({ invoiceRef: "  F-1042 " })).toEqual({ invoiceRef: "F-1042" });
    expect(invoiceRefSchema.parse({ invoiceRef: "   " })).toEqual({ invoiceRef: null });
  });

  it("refuses a number longer than 60 characters", () => {
    const long = invoiceRefSchema.safeParse({ invoiceRef: "a".repeat(61) });
    expect(long.success).toBe(false);
    expect(long.error?.issues[0]?.message).toBe("Fakturanumret får vara högst 60 tecken");
  });

  it("needs both a customer and an invoice id", () => {
    expect(invoiceIdSchema.safeParse({ customerId: "c1", invoiceId: "i1" }).success).toBe(true);
    expect(invoiceIdSchema.safeParse({ customerId: "c1", invoiceId: " " }).success).toBe(false);
    expect(invoiceIdSchema.safeParse({ customerId: "", invoiceId: "i1" }).success).toBe(false);
    expect(
      updateInvoiceRefSchema.safeParse({
        customerId: "c1",
        invoiceId: "",
        invoice: { invoiceRef: "F-1" },
      }).success,
    ).toBe(false);
  });
});
