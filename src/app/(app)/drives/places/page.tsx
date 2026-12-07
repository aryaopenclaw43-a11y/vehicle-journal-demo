import type { Metadata } from "next";
import Link from "next/link";

import { MapPin } from "lucide-react";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { EmptyState } from "@/components/kit/states";
import { PageHeader } from "@/components/page-header";
import { read } from "@/server/db";
import { getAllDrives } from "@/server/drive-data";
import { figure } from "@/server/prepared";
import { getHomeMoney } from "@/server/money";
import { TZ } from "@/server/journal-data";
import { NamePlaces } from "./name-places";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Places visited" };

const day = (d: Date) => d.toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });

export default async function PlacesPage({ searchParams }: { searchParams: Promise<{ place?: string }> }) {
  const { place } = await searchParams;
  const [places, all] = await Promise.all([figure("places-visited"), getAllDrives()]);
  const drives0 = place ? all.filter((d) => (d.to ?? "Unknown place").split(",")[0] === place) : [];
  const drives = drives0;
  // Place page figures: time spent, usual arrival battery, cost to get there and back, and this place's records.
  const median = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  let stats: { stay: number | null; stays: number; arrival: number | null; arrivals: number; cost: number | null; longest?: (typeof drives)[number]; coldest?: (typeof drives)[number]; leanest?: (typeof drives)[number] } | null = null;
  if (place && drives.length) {
    const sorted = [...all].sort((a, b) => a.start.getTime() - b.start.getTime());
    const stayMin: number[] = [];
    for (const d of drives) {
      const next = sorted.find((x) => x.start > d.end);
      const gap = next ? (next.start.getTime() - d.end.getTime()) / 60_000 : null;
      if (gap != null && gap < 24 * 60) stayMin.push(gap);
    }
    const bat = await read<{ b: number }>("select p.battery_level as b from drives d join positions p on p.id = d.end_position_id where d.id = any($1::int[]) and p.battery_level is not null", [drives.map((d) => d.id)]).catch(() => []);
    const money = await getHomeMoney().catch(() => null);
    const km = median(drives.filter((d) => d.km > 0.3).map((d) => d.km));
    const withWh = drives.filter((d) => d.whKm != null && d.km >= 1);
    stats = {
      stay: median(stayMin), stays: stayMin.length, arrival: bat.length >= 3 ? median(bat.map((r) => r.b)) : null, arrivals: bat.length,
      cost: km != null && money ? km * 2 * money.basis.elecPerKm : null,
      longest: [...drives].sort((a, b) => b.km - a.km)[0],
      coldest: [...drives].filter((d) => d.temp != null).sort((a, b) => (a.temp as number) - (b.temp as number))[0],
      leanest: withWh.sort((a, b) => (a.whKm as number) - (b.whKm as number))[0],
    };
  }
  const hm = (m: number) => (m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Places visited"
        info={
          <InfoButton title="Places visited">
            <p>Where your drives ended, ranked by how many times. Home and school use the places set in Settings; other places use TeslaMate's geofence or street name. Tap a place to see its drives.</p>
          </InfoButton>
        }
      />
      <NamePlaces />
      {places.length === 0 ? (
        <Card>
          <EmptyState>No drives yet.</EmptyState>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <List heading="Ranked by visits">
            {places.slice(0, 40).map((p) => (
              <Row
                key={p.place}
                icon={MapPin}
                tone="info"
                label={p.place}
                sub={`${p.visits} ${p.visits === 1 ? "visit" : "visits"} · ${p.km.toFixed(0)} km · last ${day(p.last)}`}
                href={`/drives/places?place=${encodeURIComponent(p.place)}`}
                selected={p.place === place}
              />
            ))}
          </List>
          {place && stats && (
            <Card title={place} subtitle="Place summary" className="lg:col-span-2" info={<InfoButton title="Place summary"><p>Time spent is from arriving to the next drive, for stays under a day, so it is a median of {stats.stays} stays. Arrival battery is the median charge at the end of drives here ({stats.arrivals} drives, shown from 3). Cost there and back is an estimate: the usual distance twice, at your average electricity cost per km.</p></InfoButton>}>
              <Link data-private className="inline-flex min-h-11 items-center text-champagne underline" href={`/drives/streets/art?look=passport&place=${encodeURIComponent(place)}`}>Passport stamps for this place</Link>
              <dl className="t-subhead grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                <div><dt className="text-text-3">Visits</dt><dd>{drives.length}</dd></div>
                <div><dt className="text-text-3">Usual stay</dt><dd>{stats.stay == null ? "Not enough yet" : hm(stats.stay)}</dd></div>
                <div><dt className="text-text-3">Usual arrival battery</dt><dd>{stats.arrival == null ? "Not enough yet" : `${Math.round(stats.arrival)}%`}</dd></div>
                <div><dt className="text-text-3">There and back (est.)</dt><dd>{stats.cost == null ? "–" : `$${stats.cost.toFixed(2)}`}</dd></div>
              </dl>
              <ul className="t-subhead mt-3 grid gap-1 border-t border-separator pt-3 text-text-2">
                {stats.longest && <li>Longest drive here: {stats.longest.km.toFixed(1)} km on {day(stats.longest.start)}</li>}
                {stats.coldest && stats.coldest.temp != null && <li>Coldest: {Math.round(stats.coldest.temp)} °C on {day(stats.coldest.start)}</li>}
                {stats.leanest && stats.leanest.whKm != null && <li>Most efficient: {Math.round(stats.leanest.whKm)} Wh/km on {day(stats.leanest.start)}</li>}
              </ul>
            </Card>
          )}
          {place && (
            <List heading={`Drives to ${place}`}>
              {drives.slice(0, 50).map((d) => (
                <Row key={d.id} label={`${(d.from ?? "?").split(",")[0]} → ${place}`} sub={`${day(d.start)} · ${d.minutes} min`} value={`${d.km.toFixed(1)} km`} href={`/drives/${d.id}`} />
              ))}
            </List>
          )}
        </div>
      )}
    </div>
  );
}
