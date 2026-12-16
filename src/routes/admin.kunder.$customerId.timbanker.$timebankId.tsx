import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";

import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { TimebankForm } from "#/components/customers/timebank-form.tsx";
import { Alert, AlertDescription } from "#/components/ui/alert.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import type { TimebankFormValues } from "#/lib/schemas/customer.ts";
import { getCustomer, updateTimebankFn } from "#/server/customers.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/timbanker/$timebankId")({
  loader: async ({ params }) => {
    const detail = await getCustomer({ data: { customerId: params.customerId } });
    // Only a bank of this customer counts: an id from another customer is "not found".
    const bank = detail.timebanks.find((candidate) => candidate.id === params.timebankId);
    if (!bank) throw notFound();
    return { customer: detail.customer, bank };
  },
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Ändra timbank · Timbank" }] }),
  component: EditTimebank,
});

function EditTimebank() {
  const { customer, bank } = Route.useLoaderData();
  const router = useRouter();

  async function save(values: TimebankFormValues): Promise<string | undefined> {
    const result = await updateTimebankFn({
      data: { customerId: customer.id, timebankId: bank.id, ...values },
    });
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
          <CardTitle className="text-xl">Ändra timbank</CardTitle>
        </CardHeader>
        <CardContent>
          {bank.locked ? (
            <Alert role="status">
              <AlertDescription>
                Timbanken ligger i en period som redan är fakturerad och kan inte ändras.
              </AlertDescription>
            </Alert>
          ) : (
            <TimebankForm
              defaultValues={{
                hours: String(bank.hours),
                priceSek: String(bank.priceSek),
                purchasedAt: bank.purchasedAt,
                note: bank.note ?? "",
              }}
              submitLabel="Spara"
              save={save}
              onSaved={() =>
                router.navigate({
                  to: "/admin/kunder/$customerId",
                  params: { customerId: customer.id },
                })
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
