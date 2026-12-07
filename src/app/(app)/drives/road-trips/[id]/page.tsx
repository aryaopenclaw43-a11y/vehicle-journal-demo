import Link from "next/link";
import { notFound } from "next/navigation";

import { money } from "@/lib/format";
import { missionFacts, missionTimeline, tripTitle, tripTrail } from "@/lib/road-trips";
import { getAllDrives } from "@/server/drive-data";
import { loadState as loadGuardianState } from "@/server/guardian";
import { chargeCost, getCharges, getCostBook, getPrices, TZ } from "@/server/journal-data";
import { loadRoadTrips, loadTripPoints } from "@/server/road-trips";
import { MissionPatch } from "../mission-patch";
import { TripEditor } from "./trip-editor";
import { getZones } from "@/server/privacy-zones";

const clock = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default async function MissionPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const { available, trips, edits } = await loadRoadTrips();
  if (!available) return <p>Road trip records are unavailable right now. <Link href="/drives/road-trips">Back to Road trips</Link></p>;
  const index = trips.findIndex((t) => t.drives[0]?.id === id);
  const trip = trips[index];
  if (!trip) notFound();

  const first = trip.drives[0];
  const last = trip.drives[trip.drives.length - 1];
  const ids = new Set(trip.drives.map((drive) => drive.id));
  const zones = await getZones().catch(() => []);
  const [all, charges, points, prices, costBook, guardian] = await Promise.all([
    getAllDrives().catch(() => []), getCharges().catch(() => null), loadTripPoints([...ids]).catch(() => []),
    getPrices().catch(() => null), getCostBook().catch(() => null), loadGuardianState().catch(() => null),
  ]);
  const facts = missionFacts(all.filter((drive) => ids.has(drive.id)));
  const timeline = missionTimeline(trip.drives, charges ?? []);
  const route = tripTrail(points, 640, 250, 22);
  const costRows = new Map(timeline.flatMap((entry) => {
    if (entry.kind !== "charge" || !prices || !costBook) return [];
    const result = chargeCost(entry.charge, prices, costBook);
    const priceKey = result.source === "landlord rate" ? "landlord" : "fast";
    if ((result.source === "landlord rate" || result.source === "default fast rate") && prices.on(priceKey, entry.charge.day) == null) return [];
    return [[entry.charge.id, result] as const];
  }));
  const stops = timeline.filter((entry) => entry.kind === "charge").length;
  const chargeTotal = [...costRows.values()].reduce((total, entry) => total + entry.cost, 0);
  const notices = Object.values(guardian?.notices ?? {}).filter((item) => {
    const time = Date.parse(item.first);
    return time >= first.start && time <= last.end;
  }).sort((a, b) => a.first.localeCompare(b.first));
  const neighbors = trips.slice(Math.max(0, index - 1), index + 2).filter((neighbor) => neighbor !== trip).map((neighbor) => ({
    id: neighbor.drives[0].id,
    label: `${neighbor.drives[0].startDay} · ${tripTitle(neighbor)}`,
  }));
  return (
    <article className="mx-auto grid max-w-3xl gap-5 rounded-2xl border bg-surface-1 p-5 sm:p-9 print:bg-white print:text-black">
      <header className="border-b pb-4">
        <Link href="/drives/road-trips" className="inline-flex min-h-11 items-center text-sm text-champagne print:hidden">Road trips</Link>
        <h1 className="t-serif text-4xl">Mission debrief</h1>
        {trip.name ? <p className="mt-2 t-headline" data-private>{trip.name}</p> : null}
        <p className="mt-2 text-text-2">{first.startDay}{last.endDay !== first.startDay ? ` to ${last.endDay}` : ""} · Demo region time</p>
        <p className="text-sm text-text-2">Use your browser’s Print command for a paper or PDF copy.</p>
      </header>
      <MissionPatch trip={trip} points={points} zones={zones} />
      {edits ? <TripEditor key={edits.revision} id={id} name={trip.name} revision={edits.revision} neighbors={neighbors}
        splits={trip.drives.slice(1).map((drive) => ({ id: drive.id, label: clock.format(drive.start) }))} /> : null}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div><dt>Recorded distance</dt><dd className="t-headline">{trip.km.toLocaleString("en-CA", { maximumFractionDigits: 1 })} km</dd></div>
        <div><dt>Driving energy estimate</dt><dd><span className="t-headline">{facts.energyKwh == null ? "Unavailable" : `${facts.energyKwh.toFixed(1)} kWh`}</span>
          {facts.coveredDrives ? <span className="block text-sm text-text-2">From recorded efficiency on {facts.coveredDrives} of {trip.drives.length} drives.</span> : null}</dd>
        </div>
        <div><dt>Outside readings</dt><dd className="t-headline">{facts.coldest == null || facts.warmest == null ? "Unavailable" : `${Math.round(facts.coldest)} to ${Math.round(facts.warmest)} °C`}</dd></div>
        <div><dt>Charges started during trip</dt><dd className="t-headline">{charges ? stops : "Unavailable"}</dd></div>
      </dl>
      <section aria-labelledby="combined-trip-trail">
        <h2 id="combined-trip-trail" className="t-headline">Combined trail</h2>
        {route.length ? <svg viewBox="0 0 640 250" role="img" aria-label={`Recorded trail with ${route.length} drive segments`} data-private className="mt-2 w-full rounded-xl border bg-[#293c3d]">
          {route.map((line) => <polyline key={line.driveId} points={line.points} fill="none" stroke="#ebc98e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />)}
        </svg> : <p className="text-sm text-text-2">No recorded trail is available.</p>}
        {facts.mostEfficient && facts.leastEfficient && facts.mostEfficient.id !== facts.leastEfficient.id ? <p className="mt-2 flex flex-wrap gap-x-4 text-sm">
          <Link href={`/drives/${facts.mostEfficient.id}`} className="inline-flex min-h-11 items-center text-champagne">Most efficient drive · {Math.round(facts.mostEfficient.whKm)} Wh/km</Link>
          <Link href={`/drives/${facts.leastEfficient.id}`} className="inline-flex min-h-11 items-center text-champagne">Least efficient drive · {Math.round(facts.leastEfficient.whKm)} Wh/km</Link>
        </p> : null}
      </section>
      <section aria-labelledby="mission-trail">
        <h2 id="mission-trail" className="t-headline">Drive and charge timeline</h2>
        <ol className="mt-2 grid gap-2">
          {timeline.map((entry) => {
            const id = entry.kind === "drive" ? entry.drive.id : entry.charge.id;
            const cost = entry.kind === "charge" ? costRows.get(id) : undefined;
            return <li key={`${entry.kind}-${id}`} className="flex min-h-11 flex-wrap items-center gap-x-3 border-b">
              <Link href={`/${entry.kind === "drive" ? "drives" : "charging"}/${id}`} className="inline-flex min-h-11 items-center text-champagne">{entry.kind === "drive" ? "Drive" : "Charge"} · {clock.format(entry.time)}</Link>
              <span className="text-text-2">{entry.kind === "drive" ? `${entry.drive.km.toFixed(1)} km` : `${entry.charge.used.toFixed(1)} kWh from the charger`}</span>
              {cost ? <span>{money(cost.cost, true)} · {cost.source}</span> : null}
            </li>;
          })}
        </ol>
      </section>
      <section aria-labelledby="mission-cost">
        <h2 id="mission-cost" className="t-headline">Charging costs</h2>
        <p>{!charges ? "Charge records are unavailable." : !stops ? "No charging stops were recorded during the trip." : !costRows.size ? "No prices are available for the recorded stops." : `${money(chargeTotal, true)} across ${costRows.size} of ${stops} stops. Rates are estimates where no amount was entered.`}</p>
      </section>
      <section aria-labelledby="mission-guardian">
        <h2 id="mission-guardian" className="t-headline">Guardian notices</h2>
        {notices.length ? <ul className="grid gap-2" data-private>{notices.map(({ first, notice }) => <li key={notice.id}>
          <p className="font-medium">{notice.title}</p><p className="text-text-2">First observed {clock.format(new Date(first))}</p>
        </li>)}</ul> : <p className="text-text-2">{guardian ? "No retained notice was first observed during the trip." : "Guardian history is unavailable."}</p>}
      </section>
    </article>
  );
}
