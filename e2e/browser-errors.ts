import type { Page } from "@playwright/test";

/**
 * Collects console errors and page errors, so a test can fail on them at the end. Pass `ignore`
 * for an error the test causes on purpose, such as the 401 from a wrong password.
 */
export function watchBrowserErrors(page: Page, ignore: RegExp[] = []): string[] {
  const errors: string[] = [];
  const keep = (text: string) => !ignore.some((pattern) => pattern.test(text));

  page.on("console", (message) => {
    if (message.type() === "error" && keep(message.text())) {
      errors.push(`console.error: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => {
    if (keep(error.message)) errors.push(`page error: ${error.message}`);
  });
  return errors;
}
