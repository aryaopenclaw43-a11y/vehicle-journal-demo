import { type RoadTrip, type TripPoint, tripTitle, tripTrail } from "@/lib/road-trips";
import { trimPath, type Zone } from "@/lib/privacy-zones";

/** Each drive's points with its start and end cut at the edge of any privacy zone. */
function trimmed(points: TripPoint[], zones: Zone[]): TripPoint[] {
  if (!zones.length) return points;
  const byDrive = new Map<number, TripPoint[]>();
  for (const p of points) byDrive.set(p.driveId, [...(byDrive.get(p.driveId) ?? []), p]);
  return [...byDrive].flatMap(([driveId, list]) => {
    const path = trimPath({ lat: list.map((p) => p.lat), lon: list.map((p) => p.lon) }, zones);
    return path.lat.map((lat, i) => ({ driveId, lat, lon: path.lon[i] }));
  });
}

export function MissionPatch({ trip, points: all, zones = [] }: { trip: RoadTrip; points: TripPoint[]; zones?: Zone[] }) {
  const points = trimmed(all, zones);
  const name = tripTitle(trip);
  const year = trip.drives[0].startDay.slice(0, 4);
  const title = [...name].length > 23 ? `${[...name].slice(0, 22).join("")}…` : name;
  const lines = tripTrail(points, 148, 68, 10);
  return <svg viewBox="0 0 200 200" role="img" aria-label={`${name}, ${year} mission patch${lines.length ? " with the recorded route" : ""}`} className="h-auto w-40 max-w-full" data-private>
    <circle cx="100" cy="100" r="96" fill="#293c3d" stroke="#a87a44" strokeWidth="4" />
    <circle cx="100" cy="100" r="88" fill="none" stroke="#ebc98e" strokeDasharray="2 4" strokeWidth="2" />
    <text x="100" y="59" textAnchor="middle" fill="#fff6de" fontSize="11" fontWeight="bold">{title}</text>
    <g transform="translate(26 66)" fill="none" stroke="#ebc98e" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5">
      {lines.map((line) => <polyline key={line.driveId} points={line.points} />)}
    </g>
    <text x="100" y="154" textAnchor="middle" fill="#fff6de" fontSize="14" letterSpacing="3">{year}</text>
  </svg>;
}
