import Link from "next/link";
import { cookies } from "next/headers";
import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { getSettings } from "@/server/journal-data";
import { pickTiles } from "@/server/map-tiles";
import { earningAreas } from "@/server/earning-areas";
import { EarningsAreaMap } from "./map";

export default async function AreasPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const [search, jar, settings] = await Promise.all([searchParams, cookies(), getSettings()]);
  const view = search.view === "waiting" || search.view === "zones" ? search.view : "pickups";
  const demo = jar.get("demo")?.value === "1";
  const data = demo ? null : await earningAreas().catch(() => null);
  const title = { pickups: "Pickups", waiting: "Waiting", zones: "Best zones" }[view];
  return <div className="grid gap-4">
    <PageHeader title={title} sub="Local earnings maps" info={<InfoButton title={title}>
      <p>Pickups show the starts of Uber-tagged drives. A tagged start may be a pickup, repositioning, or another stop.</p>
      <p>Waiting uses gaps between consecutive Uber drives in the same completed shift with nearby stationary endpoints. It is an estimate of time parked.</p>
      <p>Zone rates spread entered totals including tips over that day’s tagged drives, half by duration and half by distance. The hourly rate uses recorded trip time. Each zone or wait area needs three distinct completed shifts.</p>
    </InfoButton>} />
    <nav aria-label="Earnings maps" className="flex flex-wrap gap-2">{(["pickups", "waiting", "zones"] as const).map((key) => <Link key={key} aria-current={view === key ? "page" : undefined}
      href={`/trips/earnings/areas?view=${key}`} className="flex min-h-11 items-center rounded-xl border px-3 capitalize text-champagne">{key}</Link>)}</nav>
    {demo ? <p>Earnings maps are hidden in Demo.</p> : data ? <EarningsAreaMap view={view} data={{ pickups: data.pickups, waiting: data.waiting, zones: data.zones, shifts: data.shifts }}
      theme={jar.get("theme")?.value === "light" ? "light" : "dark"} tiles={pickTiles(settings) === "none" ? "none" : "local"} /> : <p>The earnings map data is unavailable.</p>}
  </div>;
}
