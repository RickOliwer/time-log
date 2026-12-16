import { createFileRoute, Link, useRouter } from "@tanstack/react-router";

import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { TimebankForm } from "#/components/customers/timebank-form.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { todayInSweden } from "#/lib/dates.ts";
import type { TimebankFormValues } from "#/lib/schemas/customer.ts";
import { addTimebankFn, getCustomer } from "#/server/customers.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/timbanker/ny")({
  loader: ({ params }) => getCustomer({ data: { customerId: params.customerId } }),
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Ny timbank · Timbank" }] }),
  component: NewTimebank,
});

function NewTimebank() {
  const { customer } = Route.useLoaderData();
  const router = useRouter();

  async function save(values: TimebankFormValues): Promise<string | undefined> {
    const result = await addTimebankFn({ data: { customerId: customer.id, ...values } });
    return result.ok ? undefined : result.message;
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Link
        to="/admin/kunder/$customerId"
        params={{ customerId: customer.id }}
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        ← {customer.name}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Ny timbank</CardTitle>
        </CardHeader>
        <CardContent>
          <TimebankForm
            defaultValues={{ hours: "", priceSek: "", purchasedAt: todayInSweden(), note: "" }}
            submitLabel="Lägg till timbank"
            save={save}
            onSaved={() =>
              router.navigate({
                to: "/admin/kunder/$customerId",
                params: { customerId: customer.id },
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
