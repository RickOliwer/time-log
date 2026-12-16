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

/** The login link a customer contact asks for. There are no customer passwords. */
export function magicLinkEmail(opts: {
  readonly name: string;
  readonly link: string;
  readonly validForMinutes: number;
  readonly sessionHours: number;
}): EmailContent {
  const intro =
    "Använd länken nedan för att logga in på Timbank och se hur många timmar som finns kvar.";
  const outro = `Länken fungerar i ${opts.validForMinutes} minuter och kan bara användas en gång. Du är sedan inloggad i ${opts.sessionHours} timmar. Om du inte har begärt den här länken kan du bortse från mejlet.`;

  return {
    subject: "Din inloggningslänk till Timbank",
    html: `<p>Hej ${escapeHtml(opts.name)},</p>
<p>${intro}</p>
<p><a href="${escapeHtml(opts.link)}">Logga in</a></p>
<p>${outro}</p>`,
    text: `Hej ${opts.name},

${intro}

${opts.link}

${outro}`,
  };
}

/**
 * Tells a new contact they can sign in. It holds no login link: they ask for one themselves, so a
 * forwarded or scanned email can't sign anyone in.
 */
export function contactAddedEmail(opts: {
  readonly name: string;
  readonly company: string;
  readonly loginUrl: string;
}): EmailContent {
  const intro = `Du har lagts till som kontaktperson för ${opts.company} i Timbank. Där kan du se hur många timmar som finns kvar i er timbank och vad tiden har gått till.`;
  const how =
    "Du behöver inget lösenord. Ange din e-postadress på inloggningssidan, så skickar vi en inloggningslänk.";

  return {
    subject: `Du har lagts till i Timbank för ${opts.company}`,
    html: `<p>Hej ${escapeHtml(opts.name)},</p>
<p>${escapeHtml(intro)}</p>
<p>${how}</p>
<p><a href="${escapeHtml(opts.loginUrl)}">Gå till inloggningen</a></p>`,
    text: `Hej ${opts.name},

${intro}

${how}

${opts.loginUrl}`,
  };
}
