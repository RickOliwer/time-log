import type { AlertKind } from "#/lib/alert-kinds.ts";
import { lowBalanceEmail, type EmailContent } from "./email-templates.ts";

export interface Recipient {
  readonly name: string;
  readonly email: string;
}

export interface OutgoingEmail {
  readonly to: string;
  readonly content: EmailContent;
}

/**
 * Who gets which email when alerts are due: every admin gets the admin wording with a link to the
 * customer. The customer's contacts get the customer wording with a link to the portal, but only
 * when the customer has asked for alerts (`alertContacts`): by default customers get nothing. One email per
 * address and kind, even if an address is listed twice. Pure: sending is somewhere else, so this
 * is tested without sending anything.
 */
export function lowBalanceMessages(input: {
  readonly kinds: readonly AlertKind[];
  readonly company: string;
  readonly remainingMinutes: number;
  readonly hourlyRateSek: number;
  readonly adminUrl: string;
  readonly portalUrl: string;
  readonly admins: readonly Recipient[];
  readonly contacts: readonly Recipient[];
  /** The customer's switch. Off means the contacts are never emailed. */
  readonly alertContacts: boolean;
}): OutgoingEmail[] {
  const contacts = input.alertContacts ? input.contacts : [];

  const common = {
    company: input.company,
    remainingMinutes: input.remainingMinutes,
    hourlyRateSek: input.hourlyRateSek,
  };

  return input.kinds.flatMap((kind) => {
    const seen = new Set<string>();
    const messages: OutgoingEmail[] = [];

    for (const [audience, people, url] of [
      ["admin", input.admins, input.adminUrl],
      ["customer", contacts, input.portalUrl],
    ] as const) {
      for (const person of people) {
        const key = person.email.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        messages.push({
          to: person.email,
          content: lowBalanceEmail({ ...common, audience, kind, name: person.name, url }),
        });
      }
    }
    return messages;
  });
}
