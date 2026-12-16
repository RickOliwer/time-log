import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Progress } from "#/components/ui/progress.tsx";
import { formatHours, formatSek } from "#/lib/format.ts";
import type { PortalView } from "#/server/portal-view.ts";

/** What the customer wants to know first: how many hours are left, and whether they ran over. */
export function BalanceCard({ portal }: { portal: PortalView }) {
  const { status, purchasedHours, remainingHours } = portal;
  const share = purchasedHours > 0 ? Math.round((remainingHours / purchasedHours) * 100) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-muted-foreground text-base font-normal">
          {portal.company}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {status === "none" ? (
          <p className="text-lg">Ni har ingen timbank ännu.</p>
        ) : status === "error" ? (
          <p role="alert" className="text-destructive">
            Uppgifterna kan inte visas just nu. Hör av dig till oss så hjälper vi dig.
          </p>
        ) : (
          <>
            <p className="text-3xl font-semibold">
              Kvar: {formatHours(remainingHours)} av {formatHours(purchasedHours)}
            </p>
            <Progress
              value={share}
              aria-label="Kvarvarande timmar i timbanken"
              // A fixed text: the default is formatted in the machine's locale, which differs
              // between the server and the browser.
              getAriaValueText={(_formatted, value) => `${value ?? 0} procent kvar`}
              className="[&_[data-slot=progress-track]]:h-3"
            />
            {status === "low" && (
              <p className="text-muted-foreground">Det börjar bli lite kvar i timbanken.</p>
            )}
            {status === "empty" && <p className="text-muted-foreground">Timbanken är slut.</p>}
          </>
        )}

        {portal.uninvoicedOvertimeHours > 0 && (
          <p role="status" className="text-destructive">
            Utöver timbanken har vi arbetat {formatHours(portal.uninvoicedOvertimeHours)}. Det
            faktureras separat: {formatSek(portal.uninvoicedOvertimeSek)} exkl. moms.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
