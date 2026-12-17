import { OvertimeLinesTable } from "#/components/customers/invoice-preview.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatSek } from "#/lib/format.ts";
import type { InvoiceBasis } from "#/server/invoice-basis.ts";

/** The invoice basis as the page shows it: the same facts the email carries. */
export function InvoiceBasisView({ basis }: { basis: InvoiceBasis }) {
  const facts: [label: string, value: string][] = [
    ["Kund", basis.company],
    ["Organisationsnummer", basis.orgNr ?? "saknas"],
    ["Fakturanummer", basis.invoiceRef ?? "–"],
    ["Övertid till och med", basis.invoicedThrough],
    ["Timpris", `${formatSek(basis.rateSek)} exkl. moms`],
  ];

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">Övertid utöver köpt timbank</h3>
        <OvertimeLinesTable lines={basis.lines} />
      </div>
      <p className="font-medium">
        Att fakturera: {formatDuration(basis.minutes)} × {formatSek(basis.rateSek)} ={" "}
        {formatSek(basis.amountSek)} exkl. moms
      </p>
    </div>
  );
}
