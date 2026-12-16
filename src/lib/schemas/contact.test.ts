import { describe, expect, it } from "vite-plus/test";

import { addContactSchema, contactSchema, removeContactSchema } from "./contact.ts";

describe("contactSchema", () => {
  it("trims the name and lowercases the address", () => {
    expect(contactSchema.parse({ name: "  Anna Svensson ", email: "  Anna@Kund.SE " })).toEqual({
      name: "Anna Svensson",
      email: "anna@kund.se",
    });
  });

  it.each([
    ["", "anna@kund.se", "Ange namn"],
    ["   ", "anna@kund.se", "Ange namn"],
    ["x".repeat(121), "anna@kund.se", "Namnet får vara högst 120 tecken"],
    ["Anna", "", "Ange en giltig e-postadress"],
    ["Anna", "inte-en-adress", "Ange en giltig e-postadress"],
    ["Anna", "anna@", "Ange en giltig e-postadress"],
  ])("refuses name %j and email %j: %s", (name, email, message) => {
    const result = contactSchema.safeParse({ name, email });

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toContain(message);
  });
});

describe("the server inputs", () => {
  it("add needs a customer and a valid contact", () => {
    expect(
      addContactSchema.safeParse({ customerId: "c1", contact: { name: "A", email: "a@b.se" } })
        .success,
    ).toBe(true);
    expect(addContactSchema.safeParse({ contact: { name: "A", email: "a@b.se" } }).success).toBe(
      false,
    );
    expect(
      addContactSchema.safeParse({ customerId: "c1", contact: { name: "", email: "a@b.se" } })
        .success,
    ).toBe(false);
  });

  it("remove needs a customer and a contact id", () => {
    expect(removeContactSchema.safeParse({ customerId: "c1", contactId: "u1" }).success).toBe(true);
    expect(removeContactSchema.safeParse({ customerId: "c1", contactId: "" }).success).toBe(false);
    expect(removeContactSchema.safeParse({ contactId: "u1" }).success).toBe(false);
  });
});
