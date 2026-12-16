import { createFileRoute, Link, useRouter } from "@tanstack/react-router";

import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { TimeEntryForm } from "#/components/customers/time-entry-form.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { todayInSweden } from "#/lib/dates.ts";
import type { TimeEntryFormValues } from "#/lib/schemas/time-entry.ts";
import { getCustomer } from "#/server/customers.fn.ts";
import { addTimeEntryFn } from "#/server/time-entries.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/tid/ny")({
  loader: ({ params }) => getCustomer({ data: { customerId: params.customerId } }),
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Logga tid · Timbank" }] }),
  component: LogTime,
});

function LogTime() {
  const { customer } = Route.useLoaderData();
  const router = useRouter();

  async function save(values: TimeEntryFormValues): Promise<string | undefined> {
    const result = await addTimeEntryFn({ data: { customerId: customer.id, entry: values } });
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
          <CardTitle className="text-xl">Logga tid</CardTitle>
        </CardHeader>
        <CardContent>
          <TimeEntryForm
            defaultValues={{ workDate: todayInSweden(), hours: "", minutes: "", description: "" }}
            submitLabel="Logga tid"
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
