import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";

import { CustomerStatusBadge } from "#/components/customers/customer-status-badge.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatHours, formatSek } from "#/lib/format.ts";
import type { CustomerSummary } from "#/server/customer-summary.ts";

const column = createColumnHelper<CustomerSummary>();

const columns = [
  column.accessor("name", {
    header: "Kund",
    cell: ({ row }) => (
      <div className="flex flex-col">
        <Link
          to="/admin/kunder/$customerId"
          params={{ customerId: row.original.id }}
          className="font-medium underline-offset-4 hover:underline"
        >
          {row.original.name}
        </Link>
        {row.original.orgNr && (
          <span className="text-muted-foreground text-xs">{row.original.orgNr}</span>
        )}
      </div>
    ),
  }),
  column.display({
    id: "remaining",
    header: "Kvar",
    cell: ({ row }) =>
      row.original.status === "none" || row.original.status === "error"
        ? "–"
        : row.original.monthly?.thisMonth
          ? `${formatDuration(row.original.remainingMinutes)} (${formatHours(row.original.monthly.thisMonth.hours)}/mån)`
          : `${formatDuration(row.original.remainingMinutes)} av ${formatDuration(row.original.purchasedMinutes)}`,
  }),
  column.accessor("status", {
    header: "Status",
    cell: ({ getValue }) => <CustomerStatusBadge status={getValue()} />,
  }),
  column.display({
    id: "overtime",
    header: "Ofakturerad övertid",
    cell: ({ row }) =>
      row.original.uninvoicedOvertimeMinutes > 0
        ? `${formatDuration(row.original.uninvoicedOvertimeMinutes)} · ${formatSek(row.original.uninvoicedOvertimeSek)} exkl. moms`
        : "–",
  }),
];

export function CustomerTable({ customers }: { customers: readonly CustomerSummary[] }) {
  const data = useMemo(() => [...customers], [customers]);
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (customer) => customer.id,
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
              Inga kunder ännu.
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
