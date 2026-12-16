/**
 * CSV for Swedish spreadsheet programs: fields are separated by semicolons, because a comma is the
 * decimal mark there, and rows end with CRLF. The caller adds a byte order mark so that å, ä and ö
 * open correctly in Excel.
 */

export type CsvValue = string | number;

const NEEDS_QUOTES = /[;"\r\n]/;
// A cell that starts like this is read as a formula by a spreadsheet. A work description typed by
// anyone could hold one, so such a text gets a leading apostrophe and stays text.
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: CsvValue): string {
  if (typeof value === "number") return String(value);

  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: readonly (readonly CsvValue[])[]): string {
  return rows.map((row) => row.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
