import { describe, expect, it } from "vite-plus/test";

import {
  contactAddedEmail,
  lowBalanceEmail,
  escapeHtml,
  magicLinkEmail,
  invitationEmail,
  passwordSetupEmail,
} from "./email-templates.ts";

const link = "https://timbank.example/api/auth/reset-password/tok?callbackURL=%2Faterstall";

describe("passwordSetupEmail", () => {
  it("welcomes an invited person and links to choosing a password", () => {
    const email = passwordSetupEmail({ kind: "invite", name: "Bo", link, validForHours: 24 });

    expect(email.subject).toBe("Du har blivit inbjuden till Timbank");
    expect(email.text).toContain("Hej Bo,");
    expect(email.text).toContain("Du har blivit inbjuden");
    expect(email.text).toContain(link);
    expect(email.text).toContain("24 timmar");
    expect(email.html).toContain("Välj lösenord");
  });

  it("tells someone who asked for a reset what to do if it was not them", () => {
    const email = passwordSetupEmail({ kind: "reset", name: "Bo", link, validForHours: 24 });

    expect(email.subject).toBe("Återställ ditt lösenord för Timbank");
    expect(email.text).toContain("Om du inte har begärt detta");
    expect(email.html).toContain("Återställ lösenordet");
  });

  it("does not add the 'not you' line to an invitation", () => {
    const email = passwordSetupEmail({ kind: "invite", name: "Bo", link, validForHours: 24 });

    expect(email.text).not.toContain("Om du inte har begärt detta");
  });

  it("keeps a name with HTML out of the HTML body", () => {
    const email = passwordSetupEmail({
      kind: "invite",
      name: `<img src=x onerror="alert(1)">`,
      link,
      validForHours: 24,
    });

    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("escapes the link in the HTML body", () => {
    const email = passwordSetupEmail({
      kind: "reset",
      name: "Bo",
      link: 'https://x.example/?a=1&b="2"',
      validForHours: 24,
    });

    expect(email.html).toContain('href="https://x.example/?a=1&amp;b=&quot;2&quot;"');
  });
});

describe("escapeHtml", () => {
  it("escapes the five characters that matter", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });
});

describe("magicLinkEmail", () => {
  const email = magicLinkEmail({
    name: "Anna <b>",
    link: "https://timbank.example/logga-in-med-lank?token=a&b=c",
    validForMinutes: 15,
    sessionHours: 6,
  });

  it("is in Swedish and says how long the link and the login last", () => {
    expect(email.subject).toBe("Din inloggningslänk till Timbank");
    expect(email.text).toContain("Länken fungerar i 15 minuter och kan bara användas en gång.");
    expect(email.text).toContain("inloggad i 6 timmar");
  });

  it("puts the link in both the html and the text version", () => {
    expect(email.text).toContain("https://timbank.example/logga-in-med-lank?token=a&b=c");
    expect(email.html).toContain(
      'href="https://timbank.example/logga-in-med-lank?token=a&amp;b=c"',
    );
  });

  it("escapes the name in the html", () => {
    expect(email.html).toContain("Hej Anna &lt;b&gt;,");
    expect(email.html).not.toContain("<b>");
  });
});

describe("contactAddedEmail", () => {
  const email = contactAddedEmail({
    name: "Anna <b>",
    company: "Kund & Co AB",
    loginUrl: "https://timbank.example/login",
  });

  it("names the company and says no password is needed", () => {
    expect(email.subject).toBe("Du har lagts till i Timbank för Kund & Co AB");
    expect(email.text).toContain("kontaktperson för Kund & Co AB");
    expect(email.text).toContain("Du behöver inget lösenord");
  });

  it("links to the login page, and holds no login link of its own", () => {
    expect(email.text).toContain("https://timbank.example/login");
    expect(email.html).toContain('href="https://timbank.example/login"');
    expect(email.text).not.toContain("token=");
  });

  it("escapes the name and the company in the html version", () => {
    expect(email.html).toContain("Hej Anna &lt;b&gt;,");
    expect(email.html).toContain("Kund &amp; Co AB");
    expect(email.html).not.toContain("<b>");
  });
});

describe("lowBalanceEmail", () => {
  const base = {
    name: "Anna <b>",
    company: "Kund & Co AB",
    remainingMinutes: 4 * 60,
    hourlyRateSek: 1250,
    url: "https://timbank.example/portal",
  };

  it("tells a customer that the hours are running low, without any price", () => {
    const email = lowBalanceEmail({ ...base, audience: "customer", kind: "low" });

    expect(email.subject).toBe("Det börjar bli lite kvar i er timbank");
    expect(email.text).toContain("Ni har 4 timmar kvar");
    expect(email.text).not.toContain("kr per timme");
    expect(email.text).toContain("https://timbank.example/portal");
  });

  it("tells a customer that the hours are used up, and what more work costs ex moms", () => {
    const email = lowBalanceEmail({ ...base, audience: "customer", kind: "empty" });

    expect(email.subject).toBe("Er timbank är slut");
    expect(email.text).toContain("faktureras separat, 1250 kr per timme exkl. moms");
  });

  it("says 1 timme, not 1 timmar", () => {
    const email = lowBalanceEmail({
      ...base,
      remainingMinutes: 60,
      audience: "customer",
      kind: "low",
    });

    expect(email.text).toContain("Ni har 1 timme kvar");
  });

  it.each([
    [4 * 60 + 30, "Ni har 4 timmar och 30 minuter kvar"],
    [60 + 1, "Ni har 1 timme och 1 minut kvar"],
    [45, "Ni har 45 minuter kvar"],
    [1, "Ni har 1 minut kvar"],
  ])("says exactly how much is left: %i minutes", (remainingMinutes, expected) => {
    const email = lowBalanceEmail({ ...base, remainingMinutes, audience: "customer", kind: "low" });

    expect(email.text).toContain(expected);
  });

  it("names the company for an admin", () => {
    const low = lowBalanceEmail({ ...base, audience: "admin", kind: "low" });
    const empty = lowBalanceEmail({ ...base, audience: "admin", kind: "empty" });

    expect(low.subject).toBe("Låg timbank: Kund & Co AB");
    expect(low.text).toContain("Kund & Co AB har 4 timmar kvar");
    expect(empty.subject).toBe("Timbanken är slut: Kund & Co AB");
    expect(empty.text).toContain("Fortsatt arbete blir övertid");
  });

  it("escapes the name, the company and the link in the html version", () => {
    const email = lowBalanceEmail({
      ...base,
      url: "https://x.example/?a=1&b=2",
      audience: "admin",
      kind: "low",
    });

    expect(email.html).toContain("Hej Anna &lt;b&gt;,");
    expect(email.html).toContain("Kund &amp; Co AB har");
    expect(email.html).toContain('href="https://x.example/?a=1&amp;b=2"');
    expect(email.html).not.toContain("<b>");
  });
});

describe("invitationEmail", () => {
  const invite = {
    orgName: "Capace",
    inviterName: "Anna",
    role: "admin" as const,
    link: "https://timbank.example/inbjudan?id=inv-1",
    validForDays: 7,
  };

  it("says who invited them, to which org, and links to accepting", () => {
    const email = invitationEmail(invite);

    expect(email.subject).toBe("Anna har bjudit in dig till Capace i Timbank");
    expect(email.text).toContain("Anna har bjudit in dig att bli administratör för Capace");
    expect(email.text).toContain(invite.link);
    expect(email.text).toContain("i 7 dagar och kan bara användas en gång");
    expect(email.html).toContain(`href="${invite.link}"`);
    expect(email.html).toContain("Gå med i Capace");
  });

  it("names the owner's role when that is what they are invited as", () => {
    expect(invitationEmail({ ...invite, role: "owner" }).text).toContain("bli ägare av Capace");
  });

  it("escapes names in the html", () => {
    const email = invitationEmail({ ...invite, orgName: "A & <B>", inviterName: "<script>" });

    expect(email.html).toContain("A &amp; &lt;B&gt;");
    expect(email.html).not.toContain("<script>");
  });
});
