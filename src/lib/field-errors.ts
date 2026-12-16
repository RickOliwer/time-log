/**
 * TanStack Form errors are schema issues (`{ message }`) from client validation, or plain strings
 * when a validator returned one, for example a refusal from the server. `FieldError` wants
 * objects, so this turns both into `{ message }` and drops empty entries.
 */
export function fieldErrors(errors: readonly unknown[]): { message: string }[] {
  const messages: { message: string }[] = [];
  for (const error of errors) {
    if (typeof error === "string" && error) messages.push({ message: error });
    else if (typeof error === "object" && error !== null && "message" in error) {
      const { message } = error;
      if (typeof message === "string" && message) messages.push({ message });
    }
  }
  return messages;
}
