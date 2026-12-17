import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";

import { buttonVariants } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatSek } from "#/lib/format.ts";
import type { InvoiceRow } from "#/server/invoices.ts";

const column = createColumnHelper<InvoiceRow>();

export function InvoiceTable({
  customerId,
  invoices,
}: {
  customerId: string;
  invoices: readonly InvoiceRow[];
}) {
  const data = useMemo(() => [...invoices], [invoices]);

  const columns = useMemo(
    () => [
      column.accessor("invoicedThrough", { header: "Till och med" }),
      column.accessor("minutes", {
        header: "Övertid",
        cell: ({ getValue }) => formatDuration(getValue()),
      }),
      column.accessor("amountSek", {
        header: "Belopp exkl. moms",
        cell: ({ row }) => (
          <span>
            {formatSek(row.original.amountSek)}{" "}
            <span className="text-muted-foreground">({formatSek(row.original.rateSek)}/h)</span>
          </span>
        ),
      }),
      column.accessor("invoiceRef", {
        header: "Fakturanummer",
        cell: ({ getValue }) => getValue() ?? "–",
      }),
      column.accessor("basisSentOn", {
        header: "Underlag",
        cell: ({ getValue }) => {
          const sentOn = getValue();
          return sentOn ? (
            `Skickat ${sentOn}`
          ) : (
            <span className="text-muted-foreground">Inte skickat</span>
          );
        },
      }),
      column.display({
        id: "actions",
        header: () => <span className="sr-only">Åtgärder</span>,
        cell: ({ row }) => (
          <div className="flex justify-end gap-2">
            <Link
              to="/admin/kunder/$customerId/fakturor/$invoiceId"
              params={{ customerId, invoiceId: row.original.id }}
              className={buttonVariants({ variant: "outline", size: "sm" })}
              aria-label={`Underlag för övertid till och med ${row.original.invoicedThrough}`}
            >
              Underlag
            </Link>
            <a
              href={`/api/fakturor/${encodeURIComponent(customerId)}/${encodeURIComponent(row.original.id)}/csv`}
              download
              className={buttonVariants({ variant: "outline", size: "sm" })}
              aria-label={`Ladda ner CSV för övertid till och med ${row.original.invoicedThrough}`}
            >
              Ladda ner CSV
            </a>
          </div>
        ),
      }),
    ],
    [customerId],
  );

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (invoice) => invoice.id,
  });

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <TableHead key={header.id}>
                {flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columns.length} className="text-muted-foreground h-24 text-center">
              Ingen övertid är fakturerad ännu.
            </TableCell>
          </TableRow>
        ) : (
          table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
