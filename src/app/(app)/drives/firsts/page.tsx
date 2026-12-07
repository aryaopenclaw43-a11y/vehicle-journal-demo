import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { driveRecords } from "@/lib/drive-records";
import { read } from "@/server/db";
import { getAllDrives, localDay } from "@/server/drive-data";
import type { DriveItem } from "@/server/drives";
import { carId } from "@/server/live";
import { loadRoadTrips, loadTripPoints } from "@/server/road-trips";
import { MissionPatch } from "../road-trips/mission-patch";
import { getZones } from "@/server/privacy-zones";

export const metadata: Metadata = { title: "Firsts and records" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "short", year: "numeric", month: "long", day: "numeric" });
type Row = { title: string; detail: string; drive: DriveItem };

/** Firsts log (work order 8, item 76, first version): firsts and personal records found automatically in the recorded drives. Each line says what it measured and opens the drive. */
function find(drives: DriveItem[]): Row[] {
  const asc = [...drives].sort((a, b) => a.start.getTime() - b.start.getTime());
  if (!asc.length) return [];
  const rows: Row[] = [];
  const firstWhere = (p: (d: DriveItem) => boolean) => asc.find(p);
  rows.push({ title: "First recorded drive", detail: `${asc[0].km.toFixed(1)} km`, drive: asc[0] });
  const f50 = firstWhere((d) => d.km >= 50);
  if (f50) rows.push({ title: "First drive of 50 km or more", detail: `${f50.km.toFixed(1)} km`, drive: f50 });
  const f100 = firstWhere((d) => d.km >= 100);
  if (f100) rows.push({ title: "First drive of 100 km or more", detail: `${f100.km.toFixed(1)} km`, drive: f100 });
  const frost = firstWhere((d) => d.temp != null && d.temp < 0);
  if (frost) rows.push({ title: "First drive below freezing", detail: `${(frost.temp as number).toFixed(1)} °C`.replace("-", "−"), drive: frost });
  const hwy = firstWhere((d) => d.speedMax != null && d.speedMax >= 100);
  if (hwy) rows.push({ title: "First drive at 100 km/h or more", detail: `top speed ${Math.round(hwy.speedMax as number)} km/h`, drive: hwy });
  const best = (key: (d: DriveItem) => number | null, dir: 1 | -1) => asc.reduce<DriveItem | null>((a, d) => {
    const v = key(d);
    if (v == null) return a;
    const av = a ? key(a) : null;
    return av == null || (v - av) * dir > 0 ? d : a;
  }, null);
  const longest = best((d) => d.km, 1);
  if (longest) rows.push({ title: "Longest drive", detail: `${longest.km.toFixed(1)} km`, drive: longest });
  const coldest = best((d) => d.temp, -1);
  if (coldest && (coldest.temp as number) < 5) rows.push({ title: "Coldest drive", detail: `${Math.round(coldest.temp as number)} °C`.replace("-", "−"), drive: coldest });
  const fastest = best((d) => d.speedMax, 1);
  if (fastest) rows.push({ title: "Highest top speed", detail: `${Math.round(fastest.speedMax as number)} km/h`, drive: fastest });
  const power = best((d) => d.powerMax, 1);
  if (power) rows.push({ title: "Most power used", detail: `${Math.round(power.powerMax as number)} kW at the peak`, drive: power });
  const eff = asc.filter((d) => d.km >= 5 && d.whKm != null).reduce<DriveItem | null>((a, d) => (a == null || (d.whKm as number) < (a.whKm as number) ? d : a), null);
  if (eff) rows.push({ title: "Most efficient drive (5 km or more)", detail: `${Math.round(eff.whKm as number)} Wh/km`, drive: eff });
  const long = best((d) => d.minutes, 1);
  if (long) rows.push({ title: "Longest time at the wheel", detail: `${Math.floor(long.minutes / 60)} h ${Math.round(long.minutes % 60)} min`, drive: long });
  const days = Map.groupBy(asc, (drive) => localDay(drive.start));
  const dayTotals = [...days.values()].map((records) => ({
    first: records[0],
    km: records.reduce((total, drive) => total + drive.km, 0),
    complete: records.every((drive) => drive.whKm != null),
    wh: records.reduce((total, drive) => total + (drive.whKm ?? 0) * drive.km, 0),
  }));
  const hundred = dayTotals.find(({ km }) => km >= 100);
  const efficient = dayTotals.filter(({ complete, km }) => complete && km >= 5).sort((a, b) => a.wh / a.km - b.wh / b.km)[0];
  if (hundred) rows.push({ title: "First day with at least 100 km", detail: `${hundred.km.toFixed(1)} km`, drive: hundred.first });
  if (efficient) rows.push({ title: "Most efficient fully recorded day (5 km or more)", detail: `${Math.round(efficient.wh / efficient.km)} Wh/km`, drive: efficient.first });
  return rows;
}

const patchesPerPage = 12;

export default async function FirstsPage({ searchParams }: { searchParams: Promise<{ patches?: string }> }) {
  const [drives, { trips }, { patches }, [closest], [shift], [cold]] = await Promise.all([
    getAllDrives().catch(() => []), loadRoadTrips(), searchParams,
    read<{ id: number; battery: number }>(`
      select d.id, p.battery_level as battery from drives d join positions p on p.id = d.end_position_id
      where d.car_id = $1 and d.end_date is not null and p.battery_level is not null
      order by p.battery_level, d.end_date, d.id limit 1`, [carId]).catch(() => []),
    read<{ at: Date }>("select started_at as at from journal.shifts where ended_at is not null order by started_at limit 1").catch(() => []),
    read<{ at: Date; temp: number }>(`
      select at, temp_c::float as temp from journal.weather_hourly
      where source = 'archive' and temp_c <= -30 and extract(hour from at at time zone 'UTC') between 5 and 11
      order by at limit 1`).catch(() => []),
  ]);
  const rows = find(drives);
  const records = driveRecords(drives).reverse();
  const arrival = closest && drives.find((drive) => drive.id === closest.id);
  if (closest && arrival) rows.push({ title: "Lowest recorded arrival battery", detail: `${closest.battery}%`, drive: arrival });
  const lastPage = Math.max(1, Math.ceil(trips.length / patchesPerPage));
  const requested = Number(patches);
  const page = Number.isSafeInteger(requested) ? Math.min(lastPage, Math.max(1, requested)) : 1;
  const shown = trips.slice((page - 1) * patchesPerPage, page * patchesPerPage);
  const zones = await getZones().catch(() => []);
  const points = await loadTripPoints(shown.flatMap((trip) => trip.drives.map((drive) => drive.id))).catch(() => []);
  return (
    <div className="grid gap-4">
      <PageHeader title="Firsts and records" sub="Found automatically in your recorded drives. Each line opens the drive." actions={
        <Link className="inline-flex min-h-11 items-center rounded-xl border px-3 text-champagne" href="/drives/streets/art?look=passport">Passport stamps</Link>
      } />
      {rows.length ? (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.title}>
              <Link href={`/drives/${r.drive.id}`} className="press grid gap-0.5 rounded-xl border bg-surface-1 p-3 hover:bg-surface-2">
                <span className="font-medium">{r.title}</span>
                <span className="t-subhead text-text-2" data-private>
                  {r.detail} · {when(r.drive.start)}
                  {r.drive.from && r.drive.to ? ` · ${r.drive.from} to ${r.drive.to}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-subhead text-text-2">No recorded drives yet.</p>
      )}
      {records.length > 0 && <section className="grid gap-2" aria-labelledby="record-history">
        <h2 id="record-history" className="t-headline">Personal records over time</h2>
        <p className="text-sm text-text-2">Each drive set a new distance or time-at-the-wheel record in the available history. Earlier drives missing from the record may have been longer.</p>
        <ol className="grid gap-2">
          {records.map(({ drive, distance, duration }) => <li key={drive.id}>
            <Link href={`/drives/${drive.id}`} className="press grid gap-0.5 rounded-xl border bg-surface-1 p-3 hover:bg-surface-2">
              <span className="font-medium">{distance && duration ? "Distance and time records" : distance ? "Distance record" : "Time at the wheel record"}</span>
              <span className="t-subhead text-text-2" data-private>{when(drive.start)} · {distance && `${drive.km.toFixed(1)} km`}{distance && duration && " · "}{duration && `${Math.floor(Math.round(drive.minutes) / 60)} h ${Math.round(drive.minutes) % 60} min`}</span>
            </Link>
          </li>)}
        </ol>
      </section>}
      {(shift || cold) && (
        <ul className="grid gap-2">
          {shift && <li><Link href="/trips/shift" className="grid min-h-11 gap-0.5 rounded-xl border bg-surface-1 p-3 hover:bg-surface-2">First completed Uber shift <span className="text-sm text-text-2">{when(shift.at)}</span></Link></li>}
          {cold && <li><Link href={`/?day=${localDay(cold.at)}`} className="grid min-h-11 gap-0.5 rounded-xl border bg-surface-1 p-3 hover:bg-surface-2">First morning at −30 °C or below <span className="text-sm text-text-2">{when(cold.at)} · {Math.round(cold.temp)} °C from the local weather archive</span></Link></li>}
        </ul>
      )}
      {shown.length ? <section aria-labelledby="mission-patches" className="grid gap-3">
        <h2 id="mission-patches" className="t-headline">Mission patches</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((trip) => {
            const ids = new Set(trip.drives.map((drive) => drive.id));
            return <li key={trip.drives[0].id}>
              <Link className="press grid justify-items-center rounded-xl border bg-surface-1 p-3" href={`/drives/road-trips/${trip.drives[0].id}`}>
                <MissionPatch trip={trip} points={points.filter((point) => ids.has(point.driveId))} zones={zones} />
              </Link>
            </li>;
          })}
        </ul>
        {lastPage > 1 ? <nav aria-label="Mission patch pages" className="flex items-center gap-4">
          {page > 1 ? <Link className="inline-flex min-h-11 items-center text-champagne" href={`/drives/firsts?patches=${page - 1}#mission-patches`}>Previous</Link> : null}
          <span>Page {page} of {lastPage}</span>
          {page < lastPage ? <Link className="inline-flex min-h-11 items-center text-champagne" href={`/drives/firsts?patches=${page + 1}#mission-patches`}>Next</Link> : null}
        </nav> : null}
      </section> : null}
    </div>
  );
}
