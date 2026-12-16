import { Link } from "@tanstack/react-router";

export function BackToCustomers() {
  return (
    <Link to="/admin" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
      ← Alla kunder
    </Link>
  );
}
