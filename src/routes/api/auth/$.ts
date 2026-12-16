import { createFileRoute } from "@tanstack/react-router";

import { auth } from "#/lib/auth.ts";

/** Better Auth's endpoints: sign in, sign out, password reset and the admin plugin's. */
function handle({ request }: { request: Request }): Promise<Response> {
  return auth.handler(request);
}

export const Route = createFileRoute("/api/auth/$")({
  server: { handlers: { GET: handle, POST: handle } },
});
