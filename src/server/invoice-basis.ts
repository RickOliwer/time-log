/**
 * The invoice basis (fakturaunderlag) for one recorded overtime invoice: what the person who makes
 * the invoices needs. Who the customer is (name and organisation number), the overtime worked
 * outside the timbank they bought, line by line with what was done, the rate and the amount, all
 * ex moms. Pure: the page shows it and `invoices.ts` emails it, so both always say the same.
 */
import { formatDuration } from "#/lib/duration.ts";
import { formatSek } from "#/lib/format.ts";
import { escapeHtml, type EmailContent } from "./email-templates.ts";
import type { OvertimeLine } from "./invoicing.ts";

export interface InvoiceBasis {
  readonly company: string;
  readonly orgNr: string | null;
  /** Overtime worked on this date or earlier, and not on an earlier invoice, is covered. */
  readonly invoicedThrough: string;
  readonly invoiceRef: string | null;
  /** SEK per hour ex moms, as stored on the invoice. */
  readonly rateSek: number;
  readonly minutes: number;
  /** SEK ex moms, as stored on the invoice. */
  readonly amountSek: number;
  readonly lines: readonly OvertimeLine[];
}

/** Why the basis can't be sent yet, or null when it can. */
export function basisProblem(basis: InvoiceBasis): string | null {
  if (!basis.orgNr) {
    return "Kunden saknar organisationsnummer. Lägg till det under Kunduppgifter innan du skickar underlaget.";
  }
  return null;
}

/** One line per piece of work, as text. */
function lineText(line: OvertimeLine): string {
  const description = line.description.replace(/\s*[\r\n]+\s*/g, " ");
  return `${line.workDate}  ${description}  ${formatDuration(line.overtimeMinutes)}`;
}

export function invoiceBasisEmail(basis: InvoiceBasis): EmailContent {
  const subject = `Fakturaunderlag: ${basis.company}, övertid till och med ${basis.invoicedThrough}`;
  const intro = `Här är underlaget för att fakturera ${basis.company} för övertid: arbete utöver den timbank de har köpt.`;

  const facts: [label: string, value: string][] = [
    ["Kund", basis.company],
    ["Organisationsnummer", basis.orgNr ?? "saknas"],
    ...(basis.invoiceRef ? ([["Fakturanummer", basis.invoiceRef]] as [string, string][]) : []),
    ["Övertid till och med", basis.invoicedThrough],
  ];
  const totals: [label: string, value: string][] = [
    ["Summa övertid", formatDuration(basis.minutes)],
    ["Timpris", `${formatSek(basis.rateSek)} exkl. moms`],
    ["Att fakturera", `${formatSek(basis.amountSek)} exkl. moms`],
  ];

  const text = [
    "Hej,",
    "",
    intro,
    "",
    ...facts.map(([label, value]) => `${label}: ${value}`),
    "",
    "Utfört arbete:",
    ...basis.lines.map(lineText),
    "",
    ...totals.map(([label, value]) => `${label}: ${value}`),
    "",
    "Underlaget finns också som CSV i bilagan.",
  ].join("\n");

  const cell = (tag: "th" | "td", value: string) =>
    `<${tag} style="text-align:left;padding:4px 12px 4px 0">${escapeHtml(value)}</${tag}>`;
  /** A label and its value, side by side. */
  const pair = ([label, value]: [string, string]) =>
    `<tr>${cell("th", label)}${cell("td", value)}</tr>`;

  const html = `<p>Hej,</p>
<p>${escapeHtml(intro)}</p>
<table>${facts.map(pair).join("")}</table>
<h3>Utfört arbete</h3>
<table><tr>${cell("th", "Datum")}${cell("th", "Beskrivning")}${cell("th", "Övertid")}</tr>${basis.lines
    .map(
      (line) =>
        `<tr>${cell("td", line.workDate)}${cell("td", line.description)}${cell("td", formatDuration(line.overtimeMinutes))}</tr>`,
    )
    .join("")}</table>
<table>${totals.map(pair).join("")}</table>
<p>Underlaget finns också som CSV i bilagan.</p>`;

  return { subject, html, text };
}
