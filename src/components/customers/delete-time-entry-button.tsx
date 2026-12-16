import { ConfirmDeleteButton } from "#/components/confirm-delete-button.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { deleteTimeEntryFn } from "#/server/time-entries.fn.ts";
import type { TimeEntryRow } from "#/server/customers.ts";

export function DeleteTimeEntryButton({
  customerId,
  entry,
}: {
  customerId: string;
  entry: TimeEntryRow;
}) {
  return (
    <ConfirmDeleteButton
      title="Ta bort arbetet?"
      description={`${formatDuration(entry.minutesWorked)} den ${entry.workDate}. Det går inte att ångra.`}
      remove={() => deleteTimeEntryFn({ data: { customerId, entryId: entry.id } })}
    />
  );
}
