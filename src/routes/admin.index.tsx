import { createFileRoute, Link } from "@tanstack/react-router";

import { CustomerTable } from "#/components/customers/customer-table.tsx";
import { buttonVariants } from "#/components/ui/button.tsx";
import { listCustomers } from "#/server/customers.fn.ts";

export const Route = createFileRoute("/admin/")({
  loader: () => listCustomers(),
  component: Customers,
});

function Customers() {
  const { customers } = Route.useLoaderData();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Kunder</h1>
        <Link to="/admin/kunder/ny" className={buttonVariants()}>
          Ny kund
        </Link>
      </div>
      <CustomerTable customers={customers} />
    </div>
  );
}
