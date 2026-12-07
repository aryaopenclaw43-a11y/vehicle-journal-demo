import Link from "next/link";

import { tripTitle } from "@/lib/road-trips";
import { loadRoadTrips } from "@/server/road-trips";

export default async function RoadTripsPage() {
  const { eligible, available, trips } = await loadRoadTrips();
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <header>
        <Link href="/drives" className="inline-flex min-h-11 items-center text-champagne">All drives</Link>
        <h1 className="t-serif text-4xl">Road trips</h1>
        <p className="mt-2 text-text-2">Candidates from the last 365 days: a recorded drive more than 150 km from home, or a stop away from home for at least four hours across two Demo region dates. Recording gaps can hide stops.</p>
      </header>
      {!available ? <p>Road trip records are unavailable right now.</p> : !trips.length ?
        <p>{eligible ? "No qualifying trip was found in the recorded drives." : "Set a home location in Settings to find road trips."}</p> :
        <ul className="grid gap-3">
          {trips.map((trip) => <li className="rounded-2xl border bg-surface-1 p-5" key={trip.drives[0].id}>
            <p className="text-sm text-text-2">{trip.drives[0].startDay}</p>
            <h2 className="t-headline" data-private={trip.name ? "" : undefined}>{tripTitle(trip)}</h2>
            <p className="text-text-2">{trip.km.toLocaleString("en-CA", { maximumFractionDigits: 1 })} km recorded · {trip.drives.length} {trip.drives.length === 1 ? "drive" : "drives"}{trip.farthestKm != null && <span data-private> · {Math.round(trip.farthestKm)} km farthest from home</span>}</p>
            {!trip.returned && <p className="mt-1 text-sm text-text-2">Return home wasn’t recorded in this group.</p>}
            <Link href={`/drives/road-trips/${trip.drives[0].id}`} className="inline-flex min-h-11 items-center text-champagne">Open debrief</Link>
          </li>)}
        </ul>}
    </div>
  );
}
