/** Central place for env access, so what the app reads from the environment is easy to find. */

/** The address emails are sent from. It must be a sender verified in SendGrid. */
export function emailFrom(): string {
  return process.env.EMAIL_FROM || "timbank@capace.se";
}

/** The name shown as the sender of emails. */
export function emailFromName(): string {
  return process.env.EMAIL_FROM_NAME || "Timbank";
}

/**
 * Where invoice bases (fakturaunderlag) are emailed. In production it is `faktura@capace.se`
 * unless INVOICE_EMAIL says otherwise. Anywhere else it is a `.test` address unless INVOICE_EMAIL
 * is set, so a dev server or a browser test can never send one to the real inbox by mistake, even
 * with a SendGrid key on the machine.
 */
export function invoiceEmail(): string {
  const configured = process.env.INVOICE_EMAIL?.trim();
  if (configured) return configured;
  return process.env.NODE_ENV === "production" ? "faktura@capace.se" : "faktura@capace.test";
}
