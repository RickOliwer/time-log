import { describe, expect, it } from "vite-plus/test";

import {
  contactAddedEmail,
  escapeHtml,
  magicLinkEmail,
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
