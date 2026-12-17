import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { Progress } from "#/components/ui/progress.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatSek } from "#/lib/format.ts";
import type { PortalView } from "#/server/portal-view.ts";

/** What the customer wants to know first: how much time is left, and whether they ran over. */
export function BalanceCard({ portal }: { portal: PortalView }) {
  const { status, purchasedMinutes, remainingMinutes } = portal;
  const share = purchasedMinutes > 0 ? Math.round((remainingMinutes / purchasedMinutes) * 100) : 0;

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
              Kvar: {formatDuration(remainingMinutes)} av {formatDuration(purchasedMinutes)}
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

        {portal.uninvoicedOvertimeMinutes > 0 && (
          <p role="status" className="text-destructive">
            Utöver timbanken har vi arbetat {formatDuration(portal.uninvoicedOvertimeMinutes)}. Det
            faktureras separat: {formatSek(portal.uninvoicedOvertimeSek)} exkl. moms.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
