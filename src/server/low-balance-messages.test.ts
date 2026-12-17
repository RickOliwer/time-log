import { describe, expect, it } from "vite-plus/test";

import { lowBalanceMessages } from "./low-balance-messages.ts";

const base = {
  company: "Kund AB",
  remainingMinutes: 4 * 60,
  hourlyRateSek: 1250,
  adminUrl: "https://t.example/admin/kunder/1",
  portalUrl: "https://t.example/portal",
  admins: [{ name: "Rick", email: "rick@admin.test" }],
  contacts: [
    { name: "Anna", email: "anna@kund.test" },
    { name: "Bo", email: "bo@kund.test" },
  ],
  // The tests below are for a customer who asked for alerts. The default, off, is tested first.
  alertContacts: true,
};

describe("lowBalanceMessages", () => {
  it("never emails the customer's contacts unless the customer asked for alerts", () => {
    for (const kind of ["low", "empty"] as const) {
      const messages = lowBalanceMessages({ ...base, kinds: [kind], alertContacts: false });

      expect(messages.map((message) => message.to)).toEqual(["rick@admin.test"]);
      expect(messages[0]?.content.text).not.toContain("https://t.example/portal");
    }
  });

  it("sends nothing at all when the switch is off and there are no admins", () => {
    expect(
      lowBalanceMessages({ ...base, kinds: ["low"], admins: [], alertContacts: false }),
    ).toEqual([]);
  });

  it("sends nothing when no alert is due", () => {
    expect(lowBalanceMessages({ ...base, kinds: [] })).toEqual([]);
  });

  it("sends the admin wording to admins and the customer wording to every contact", () => {
    const messages = lowBalanceMessages({ ...base, kinds: ["low"] });

    expect(messages.map((message) => message.to)).toEqual([
      "rick@admin.test",
      "anna@kund.test",
      "bo@kund.test",
    ]);
    expect(messages[0]?.content.subject).toBe("Låg timbank: Kund AB");
    expect(messages[0]?.content.text).toContain("https://t.example/admin/kunder/1");
    expect(messages[1]?.content.subject).toBe("Det börjar bli lite kvar i er timbank");
    expect(messages[1]?.content.text).toContain("Hej Anna,");
    expect(messages[1]?.content.text).toContain("https://t.example/portal");
  });

  it("sends the empty wording for an empty alert", () => {
    const messages = lowBalanceMessages({ ...base, kinds: ["empty"], remainingMinutes: 0 });

    expect(messages.map((message) => message.content.subject)).toEqual([
      "Timbanken är slut: Kund AB",
      "Er timbank är slut",
      "Er timbank är slut",
    ]);
  });

  it("still tells the admins when the customer has no contacts", () => {
    const messages = lowBalanceMessages({ ...base, kinds: ["low"], contacts: [] });

    expect(messages.map((message) => message.to)).toEqual(["rick@admin.test"]);
  });

  it("sends nobody anything when there is nobody to send to", () => {
    expect(lowBalanceMessages({ ...base, kinds: ["low"], admins: [], contacts: [] })).toEqual([]);
  });

  it("sends one email per address, whatever the letter case or an extra space", () => {
    const messages = lowBalanceMessages({
      ...base,
      kinds: ["low"],
      contacts: [
        { name: "Anna", email: "anna@kund.test" },
        { name: "Anna igen", email: " ANNA@kund.test " },
      ],
    });

    expect(
      messages.filter((message) => message.to.trim().toLowerCase() === "anna@kund.test"),
    ).toHaveLength(1);
  });

  it("gives each kind its own emails when more than one is due", () => {
    const messages = lowBalanceMessages({ ...base, kinds: ["low", "empty"] });

    expect(messages).toHaveLength(6);
  });
});
