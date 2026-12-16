import { describe, expect, it } from "vite-plus/test";

import { escapeHtml, passwordSetupEmail } from "./email-templates.ts";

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
