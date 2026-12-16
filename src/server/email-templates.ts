/** Plain data for an email. The transport (SendGrid) is separate, so templates are easy to test. */
export interface EmailContent {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );
}

/**
 * One email for two cases. Someone who has not chosen a password yet has been invited. Someone who
 * has asked to reset it gets the reset wording.
 */
export function passwordSetupEmail(opts: {
  readonly kind: "invite" | "reset";
  readonly name: string;
  readonly link: string;
  readonly validForHours: number;
}): EmailContent {
  const invite = opts.kind === "invite";
  const intro = invite
    ? "Du har blivit inbjuden till Timbank, där du kan se hur många timmar som finns kvar. Välj ett lösenord för att logga in."
    : "Vi har fått en begäran om att återställa ditt lösenord för Timbank.";
  const outro = invite
    ? `Länken fungerar i ${opts.validForHours} timmar och kan bara användas en gång.`
    : `Länken fungerar i ${opts.validForHours} timmar och kan bara användas en gång. Om du inte har begärt detta kan du bortse från det här mejlet.`;

  return {
    subject: invite ? "Du har blivit inbjuden till Timbank" : "Återställ ditt lösenord för Timbank",
    html: `<p>Hej ${escapeHtml(opts.name)},</p>
<p>${intro}</p>
<p><a href="${escapeHtml(opts.link)}">${invite ? "Välj lösenord" : "Återställ lösenordet"}</a></p>
<p>${outro}</p>`,
    text: `Hej ${opts.name},

${intro}

${opts.link}

${outro}`,
  };
}
