/** A day has 24 hours, so one log entry can't be longer. */
export const MAX_MINUTES_PER_ENTRY = 24 * 60;

/** Digits only. Empty means "none" (0). */
function parsePart(text: string, max: number): number | null {
  const trimmed = text.trim();
  if (!/^\d*$/.test(trimmed)) return null;
  const value = trimmed === "" ? 0 : Number(trimmed);
  return value <= max ? value : null;
}

/**
 * The minutes in what was typed into the hours and minutes boxes, or null when either is not a
 * whole number in range (minutes 0-59, hours 0-24). An empty box counts as 0. Used for the live
 * "Debiteras" preview, so it never throws: unfinished typing is just "no answer yet".
 */
export function minutesFromParts(hours: string, minutes: string): number | null {
  const h = parsePart(hours, 24);
  const m = parsePart(minutes, 59);
  if (h === null || m === null) return null;
  return h * 60 + m;
}

/** `3 h 10 min`, `1 h`, `45 min`, and `0 h` for nothing (as in "0 h av 10 h"). */
export function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0 && minutes > 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

/** The hours and minutes boxes for a stored number of minutes, as text. */
export function partsFromMinutes(totalMinutes: number): { hours: string; minutes: string } {
  return { hours: String(Math.floor(totalMinutes / 60)), minutes: String(totalMinutes % 60) };
}
