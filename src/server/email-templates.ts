import type { AlertKind } from "#/lib/alert-kinds.ts";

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

/** An invitation to work in an org, as its owner or an admin. The link is used once. */
export function invitationEmail(opts: {
  readonly orgName: string;
  readonly inviterName: string;
  readonly role: "owner" | "admin";
  readonly link: string;
  readonly validForDays: number;
}): EmailContent {
  const as =
    opts.role === "owner"
      ? `bli ägare av ${opts.orgName}`
      : `bli administratör för ${opts.orgName}`;
  const intro = `${opts.inviterName} har bjudit in dig att ${as} i Timbank, där ni håller koll på kundernas timbanker. Välj ditt namn och ett lösenord för att komma igång.`;
  const outro = `Länken fungerar i ${opts.validForDays} dagar och kan bara användas en gång. Om du inte väntade dig det här kan du bortse från mejlet.`;
  const htmlIntro = `${escapeHtml(opts.inviterName)} har bjudit in dig att ${escapeHtml(as)} i Timbank, där ni håller koll på kundernas timbanker. Välj ditt namn och ett lösenord för att komma igång.`;

  return {
    subject: `${opts.inviterName} har bjudit in dig till ${opts.orgName} i Timbank`,
    html: `<p>Hej,</p>
<p>${htmlIntro}</p>
<p><a href="${escapeHtml(opts.link)}">Gå med i ${escapeHtml(opts.orgName)}</a></p>
<p>${outro}</p>`,
    text: `Hej,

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

/** Time left in words: `4 timmar`, `1 timme och 30 minuter`, `45 minuter`, `1 minut`. */
function durationText(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hoursPart = `${hours} ${hours === 1 ? "timme" : "timmar"}`;
  const minutesPart = `${minutes} ${minutes === 1 ? "minut" : "minuter"}`;
  if (hours === 0) return minutesPart;
  return minutes === 0 ? hoursPart : `${hoursPart} och ${minutesPart}`;
}

/**
 * The low-balance email, in two wordings: one for the customer's contacts and one for the admins.
 * "low" says the time is running low, "empty" that they have run out and what further work costs.
 */
export function lowBalanceEmail(opts: {
  readonly audience: "customer" | "admin";
  readonly kind: AlertKind;
  readonly name: string;
  readonly company: string;
  readonly remainingMinutes: number;
  readonly hourlyRateSek: number;
  readonly url: string;
}): EmailContent {
  const customer = opts.audience === "customer";
  const empty = opts.kind === "empty";

  const subject = customer
    ? empty
      ? "Er timbank är slut"
      : "Det börjar bli lite kvar i er timbank"
    : empty
      ? `Timbanken är slut: ${opts.company}`
      : `Låg timbank: ${opts.company}`;

  const intro = customer
    ? empty
      ? `Er timbank hos oss är slut. Arbete som utförs nu faktureras separat, ${opts.hourlyRateSek} kr per timme exkl. moms. Hör av dig om ni vill köpa en ny timbank.`
      : `Ni har ${durationText(opts.remainingMinutes)} kvar i er timbank hos oss. Hör av dig i god tid om ni vill köpa en ny timbank.`
    : empty
      ? `${opts.company} har inga timmar kvar. Fortsatt arbete blir övertid.`
      : `${opts.company} har ${durationText(opts.remainingMinutes)} kvar i timbanken.`;

  const linkText = customer ? "Se ert saldo" : "Öppna kunden";

  return {
    subject,
    html: `<p>Hej ${escapeHtml(opts.name)},</p>
<p>${escapeHtml(intro)}</p>
<p><a href="${escapeHtml(opts.url)}">${linkText}</a></p>`,
    text: `Hej ${opts.name},

${intro}

${opts.url}`,
  };
}
