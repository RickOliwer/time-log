import { createFileRoute } from "@tanstack/react-router";

import { BalanceCard } from "#/components/portal/balance-card.tsx";
import { PortalEntryTable } from "#/components/portal/portal-entry-table.tsx";
import { PortalTimebankTable } from "#/components/portal/portal-timebank-table.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { getPortal } from "#/server/portal.fn.ts";

export const Route = createFileRoute("/portal/")({
  loader: () => getPortal(),
  component: PortalHome,
});

function PortalHome() {
  const { portal } = Route.useLoaderData();

  if (!portal) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Din timbank</h1>
        <p role="alert" className="text-muted-foreground">
          Vi hittar inte ert företag. Hör av dig till oss så hjälper vi dig.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Din timbank</h1>
      <BalanceCard portal={portal} />

      <Card id="arbete" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="text-xl">Utfört arbete</CardTitle>
        </CardHeader>
        <CardContent>
          <PortalEntryTable entries={portal.entries} />
        </CardContent>
      </Card>

      <Card id="timbanker" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="text-xl">Era timbanker</CardTitle>
        </CardHeader>
        <CardContent>
          <PortalTimebankTable timebanks={portal.timebanks} />
        </CardContent>
      </Card>
    </div>
  );
}
