import Link from "next/link";
import { cookies } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { Card, InfoButton } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { getRouteLibrary } from "@/server/route-library";
import { Signature } from "@/components/route-signature";
import { routeMark } from "@/lib/route-signature";
import { control, RouteMetrics } from "./parts";

export default async function RoutesPage({ searchParams }: { searchParams: Promise<{ tool?: string }> }) {
  const rename = (await searchParams).tool === "rename";
  const demo = (await cookies()).get("demo")?.value === "1";
  const groups = demo ? [] : await getRouteLibrary().catch(() => null);
  return <div className="grid gap-4">
    <PageHeader title={rename ? "Choose a route to rename" : "Route library"} sub="Repeated routes from saved drives." info={<InfoButton title="How routes are found"><p>Routes need two drives with nearby start and end points in the same direction and at least 55% overlap across unique 40 m cells. Short or sparse tracks may not match. Energy estimates use the drive’s existing range-based Wh/km multiplied by distance.</p></InfoButton>} />
    <div className="flex flex-wrap gap-2">
      <Link className={control} href="/drives/routes/journeys">Journeys</Link>
      <Link className={control} href="/drives/dna">Driving DNA</Link>
    </div>
    {demo ? <p>Routes are hidden in Demo.</p> : <DiscreetPanel>
      {!groups ? <p role="alert">The track index is unavailable. Try again later.</p> : !groups.length ? <p className="text-text-2">No repeated routes yet. Results appear as the local track index catches up.</p> : groups.map((g) => <Card key={g.id}>
        <div className="grid min-w-0 gap-3">
          <Link href={`/drives/routes/${g.id}${rename ? "#route-name" : ""}`} className="flex min-h-11 min-w-0 items-center gap-3 hover:underline">
            <Signature mark={routeMark(g.id, g.seed.cells)} />
            <span className="min-w-0 [overflow-wrap:anywhere]"><strong>{g.name}</strong><span className="block text-sm text-text-2">{g.runs.length} runs</span></span>
          </Link>
          <RouteMetrics group={g} />
        </div>
      </Card>)}
    </DiscreetPanel>}
  </div>;
}
