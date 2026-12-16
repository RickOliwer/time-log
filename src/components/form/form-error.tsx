import { Alert, AlertDescription } from "#/components/ui/alert.tsx";
import { fieldErrors } from "#/lib/field-errors.ts";

/** The errors that belong to the whole form, such as a refusal from the server. */
export function FormError({ errors }: { errors: readonly unknown[] }) {
  const messages = fieldErrors(errors).map((error) => error.message);
  if (messages.length === 0) return null;

  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{messages.join(" ")}</AlertDescription>
    </Alert>
  );
}
