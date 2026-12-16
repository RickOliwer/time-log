import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/portal/")({ component: PortalHome });

function PortalHome() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">Din timbank</h1>
      <p className="text-muted-foreground">
        Här kommer du snart se hur många timmar som finns kvar.
      </p>
    </div>
  );
}
