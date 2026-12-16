const swedishNumber = new Intl.NumberFormat("sv-SE");

/** Whole hours, for people: `12 h`. */
export function formatHours(hours: number): string {
  return `${swedishNumber.format(hours)} h`;
}

/** Whole kronor ex moms, for people: `37 500 kr`. Callers say "exkl. moms" where it matters. */
export function formatSek(amountSek: number): string {
  return `${swedishNumber.format(amountSek)} kr`;
}
