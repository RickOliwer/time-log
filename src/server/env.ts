/** Central place for env access, so what the app reads from the environment is easy to find. */

/** The address emails are sent from. It must be a sender verified in SendGrid. */
export function emailFrom(): string {
  return process.env.EMAIL_FROM || "timbank@capace.se";
}

/** The name shown as the sender of emails. */
export function emailFromName(): string {
  return process.env.EMAIL_FROM_NAME || "Timbank";
}
