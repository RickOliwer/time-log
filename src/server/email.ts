import sgMail from "@sendgrid/mail";

import { emailFrom, emailFromName } from "./env.ts";
import type { EmailContent } from "./email-templates.ts";

/**
 * Sends one email through SendGrid. Without SENDGRID_API_KEY it only logs the email, and only
 * outside production, so every email flow can be tried locally. In production a missing key is an
 * error, never a silent skip.
 */
export async function sendEmail(to: string, content: EmailContent): Promise<void> {
  const apiKey = process.env.SENDGRID_API_KEY;

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") throw new Error("SENDGRID_API_KEY is not set");
    console.info(
      `[email, not sent: no SENDGRID_API_KEY] to=${to}\nsubject: ${content.subject}\n${content.text}\n`,
    );
    return;
  }

  sgMail.setApiKey(apiKey);
  await sgMail.send({
    to,
    from: { email: emailFrom(), name: emailFromName() },
    subject: content.subject,
    html: content.html,
    text: content.text,
  });
}
