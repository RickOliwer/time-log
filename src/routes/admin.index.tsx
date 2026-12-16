import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/")({ component: AdminHome });

function AdminHome() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <p className="text-muted-foreground">Här kommer kunderna och deras timbanker.</p>
    </div>
  );
}
