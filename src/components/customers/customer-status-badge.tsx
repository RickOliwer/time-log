import { Badge } from "#/components/ui/badge.tsx";
import type { CustomerStatus } from "#/server/customer-summary.ts";

const STATUS: Record<
  CustomerStatus,
  { readonly label: string; readonly variant: "default" | "secondary" | "destructive" | "outline" }
> = {
  ok: { label: "I ordning", variant: "secondary" },
  low: { label: "Låg", variant: "default" },
  empty: { label: "Slut", variant: "destructive" },
  overtime: { label: "Övertid", variant: "destructive" },
  none: { label: "Ingen timbank", variant: "outline" },
  error: { label: "Datafel", variant: "destructive" },
};

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  const { label, variant } = STATUS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
