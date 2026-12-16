import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useRef } from "react";

import { BackToCustomers } from "#/components/customers/back-link.tsx";
import { CustomerForm } from "#/components/customers/customer-form.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import type { CustomerFormValues } from "#/lib/schemas/customer.ts";
import { createCustomerFn } from "#/server/customers.fn.ts";

export const Route = createFileRoute("/admin/kunder/ny")({
  head: () => ({ meta: [{ title: "Ny kund · Timbank" }] }),
  component: NewCustomer,
});

const EMPTY: CustomerFormValues = {
  name: "",
  orgNr: "",
  hourlyRateSek: "1250",
  lowBalanceThresholdHours: "5",
  // Customers are never emailed unless they have asked for it.
  alertContacts: false,
};

function NewCustomer() {
  const router = useRouter();
  const createdId = useRef<string | null>(null);

  async function save(values: CustomerFormValues): Promise<string | undefined> {
    const result = await createCustomerFn({ data: values });
    createdId.current = result.customerId;
    return undefined;
  }

  async function openCustomer() {
    if (createdId.current) {
      await router.navigate({
        to: "/admin/kunder/$customerId",
        params: { customerId: createdId.current },
      });
    }
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <BackToCustomers />
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Ny kund</CardTitle>
        </CardHeader>
        <CardContent>
          <CustomerForm
            defaultValues={EMPTY}
            submitLabel="Skapa kund"
            save={save}
            onSaved={openCustomer}
          />
        </CardContent>
      </Card>
    </div>
  );
}
