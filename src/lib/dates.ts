const swedishDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" });

/** Today's date in Sweden as `YYYY-MM-DD`, whatever time zone the server or browser is in. */
export function todayInSweden(now: Date = new Date()): string {
  return swedishDate.format(now);
}
