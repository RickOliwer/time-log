import { ConfirmDeleteButton } from "#/components/confirm-delete-button.tsx";
import { removeContactFn } from "#/server/contacts.fn.ts";
import type { ContactRow } from "#/server/contacts.ts";

export function DeleteContactButton({
  customerId,
  contact,
}: {
  customerId: string;
  contact: ContactRow;
}) {
  return (
    <ConfirmDeleteButton
      title="Ta bort kontakten?"
      description={`${contact.name} (${contact.email}) loggas ut direkt och kan inte logga in igen.`}
      remove={() => removeContactFn({ data: { customerId, contactId: contact.id } })}
    />
  );
}
