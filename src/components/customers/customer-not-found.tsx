import { BackToCustomers } from "#/components/customers/back-link.tsx";

export function CustomerNotFound() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold">Hittades inte</h1>
      <p className="text-muted-foreground">Den här kunden eller timbanken finns inte.</p>
      <BackToCustomers />
    </div>
  );
}
