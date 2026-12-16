import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { z } from "zod";

import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { InvoiceForm } from "#/components/customers/invoice-form.tsx";
import { InvoicePreview } from "#/components/customers/invoice-preview.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { todayInSweden } from "#/lib/dates.ts";
import type { InvoiceFormValues } from "#/lib/schemas/invoice.ts";
import { getCustomer } from "#/server/customers.fn.ts";
import { createInvoiceFn, previewInvoiceFn } from "#/server/invoices.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/fakturor/ny")({
  // The date lives in the address, so the preview follows it and a reload keeps it. Without one
  // (or with one that is not a date) it is today.
  validateSearch: (search: Record<string, unknown>): { through?: string } => ({
    through: z.iso.date().safeParse(search.through).data,
  }),
  loaderDeps: ({ search }) => ({ through: search.through ?? todayInSweden() }),
  loader: async ({ params, deps }) => {
    const [detail, plan] = await Promise.all([
      getCustomer({ data: { customerId: params.customerId } }),
      previewInvoiceFn({ data: { customerId: params.customerId, through: deps.through } }),
    ]);
    return { ...detail, plan };
  },
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Fakturera övertid · Timbank" }] }),
  component: InvoiceOvertime,
});

function InvoiceOvertime() {
  const { customer, plan } = Route.useLoaderData();
  const { through } = Route.useLoaderDeps();
  const navigate = Route.useNavigate();
  const router = useRouter();

  async function save(values: InvoiceFormValues): Promise<string | undefined> {
    const result = await createInvoiceFn({ data: { customerId: customer.id, invoice: values } });
    return result.ok ? undefined : result.message;
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Link
        to="/admin/kunder/$customerId"
        params={{ customerId: customer.id }}
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        ← {customer.name}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Fakturera övertid</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <InvoiceForm
            defaultValues={{ through, invoiceRef: "" }}
            canInvoice={plan.ok}
            save={save}
            onDateChange={(date) => void navigate({ search: { through: date }, replace: true })}
            onSaved={() =>
              router.navigate({
                to: "/admin/kunder/$customerId",
                params: { customerId: customer.id },
              })
            }
          />
          <InvoicePreview plan={plan} />
        </CardContent>
      </Card>
    </div>
  );
}
