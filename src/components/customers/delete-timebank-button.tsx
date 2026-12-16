import { ConfirmDeleteButton } from "#/components/confirm-delete-button.tsx";
import { formatHours } from "#/lib/format.ts";
import { deleteTimebankFn } from "#/server/customers.fn.ts";
import type { TimebankRow } from "#/server/customers.ts";

export function DeleteTimebankButton({
  customerId,
  timebank,
}: {
  customerId: string;
  timebank: TimebankRow;
}) {
  return (
    <ConfirmDeleteButton
      title="Ta bort timbanken?"
      description={`${formatHours(timebank.hours)} köpta ${timebank.purchasedAt}. Det går inte att ångra.`}
      remove={() => deleteTimebankFn({ data: { customerId, timebankId: timebank.id } })}
    />
  );
}
