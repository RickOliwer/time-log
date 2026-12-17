import sgMail from "@sendgrid/mail";

import { deliveryFor, sendGridErrorMessage } from "./email-delivery.ts";
import { emailFrom, emailFromName } from "./env.ts";
import type { EmailContent } from "./email-templates.ts";

/** A text file sent along with an email, such as a CSV. */
export interface EmailAttachment {
  readonly filename: string;
  /** e.g. `text/csv`. */
  readonly type: string;
  readonly content: string;
}

/**
 * Sends one email through SendGrid. See `deliveryFor` for when it is only logged instead:
 * without SENDGRID_API_KEY outside production, and always for a test address (`.test` and the
 * like), so the browser tests never send real email. In production a missing key is an error,
 * never a silent skip.
 */
export async function sendEmail(
  to: string,
  content: EmailContent,
  attachments: readonly EmailAttachment[] = [],
): Promise<void> {
  const apiKey = process.env.SENDGRID_API_KEY?.trim();
  const delivery = deliveryFor({
    to,
    hasApiKey: Boolean(apiKey),
    production: process.env.NODE_ENV === "production",
  });

  switch (delivery) {
    case "missing-key":
      throw new Error("SENDGRID_API_KEY is not set");
    case "skip":
      console.info(`[email, not sent: test address] subject: ${content.subject}`);
      return;
    case "log":
      console.info(
        `[email, not sent: ${apiKey ? "test address" : "no SENDGRID_API_KEY"}] to=${to}\nsubject: ${content.subject}\n${content.text}\n` +
          attachments.map((file) => `[attachment ${file.filename}]\n${file.content}\n`).join(""),
      );
      return;
    case "send":
      break;
  }

  sgMail.setApiKey(apiKey ?? "");
  try {
    await sgMail.send({
      to,
      from: { email: emailFrom(), name: emailFromName() },
      subject: content.subject,
      html: content.html,
      text: content.text,
      attachments: attachments.map((file) => ({
        filename: file.filename,
        type: file.type,
        disposition: "attachment",
        content: Buffer.from(file.content, "utf8").toString("base64"),
      })),
    });
  } catch (error) {
    // SendGrid says why, e.g. a sender that isn't verified. The key is never in the message.
    console.error(`[email] SendGrid refused "${content.subject}": ${sendGridErrorMessage(error)}`);
    throw error;
  }
}
