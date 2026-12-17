/**
 * Whether an email is really sent, only written to the log, or refused. Pure, so it is tested
 * without sending anything; `email.ts` acts on it.
 */

export type Delivery = "send" | "log" | "skip" | "missing-key";

/**
 * Domains that can never receive email (RFC 2606 and RFC 6761). The browser tests use them, so a
 * dev server with a real SendGrid key never sends the tests' login links and alerts anywhere.
 */
const RESERVED_TOP_LEVEL = [".test", ".example", ".invalid", ".localhost"];
const RESERVED_DOMAINS = ["example.com", "example.net", "example.org"];

export function isReservedAddress(address: string): boolean {
  const domain = address.trim().toLowerCase().split("@").at(-1) ?? "";
  return (
    RESERVED_TOP_LEVEL.some((tld) => domain === tld.slice(1) || domain.endsWith(tld)) ||
    RESERVED_DOMAINS.some((reserved) => domain === reserved || domain.endsWith(`.${reserved}`))
  );
}

/**
 * - A reserved test address is never sent. Locally it is logged so the tests' flows can be
 *   followed; in production it is skipped without logging its content (which may hold a login
 *   link).
 * - Without a SendGrid key: logged locally, and an error in production. Never a silent skip.
 * - Otherwise: sent.
 */
export function deliveryFor(input: {
  readonly to: string;
  readonly hasApiKey: boolean;
  readonly production: boolean;
}): Delivery {
  if (isReservedAddress(input.to)) return input.production ? "skip" : "log";
  if (!input.hasApiKey) return input.production ? "missing-key" : "log";
  return "send";
}

/** SendGrid's own explanation of a refused email, without anything secret. */
export function sendGridErrorMessage(error: unknown): string {
  const body = (error as { response?: { body?: { errors?: { message?: string }[] } } })?.response
    ?.body;
  const messages = (body?.errors ?? [])
    .map((entry) => entry.message)
    .filter((message): message is string => typeof message === "string" && message !== "");
  if (messages.length > 0) return messages.join("; ");
  return error instanceof Error ? error.message : "Unknown error";
}
