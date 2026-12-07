import "server-only";

import { CELL_LAT, CELL_LON, type Candidate, cellKey, parseDismissed, parseNamedPlaces, pickCandidates, STOPS_NEEDED } from "@/lib/named-places";

import { read } from "./db";
import { getSettings } from "./journal-data";
import { carId } from "./live";
import { placeFinder } from "./place-finder";

/** Arrivals at spots with no geofence, counted on a grid of cells about 75 m across. Cells with enough arrivals come back with their average position. */
export async function arrivalCells(minimum = STOPS_NEEDED) {
  const rows = await read<{ gy: number; gx: number; stops: number; lat: number; lon: number; last: Date | null }>(
    `select round(p.latitude / ${CELL_LAT})::int as gy, round(p.longitude / ${CELL_LON})::int as gx, count(*)::int as stops,
            avg(p.latitude)::float as lat, avg(p.longitude)::float as lon, max(d.end_date) as last
       from drives d join positions p on p.id = d.end_position_id
      where d.car_id = $1 and d.end_date is not null and d.end_geofence_id is null and d.distance >= 0.2
      group by 1, 2 having count(*) >= $2 order by stops desc limit 40`,
    [carId, minimum],
  );
  return rows.map((r): Candidate => ({ cell: cellKey(r.gy, r.gx), stops: r.stops, lat: r.lat, lon: r.lon, last: r.last }));
}

/** Spots the car keeps arriving at that have no name yet, most visited first. */
export async function getPlacePrompts(limit = 3): Promise<Candidate[]> {
  const settings = await getSettings();
  const candidates = pickCandidates(await arrivalCells(), parseDismissed(settings.dismissed_place_prompts), placeFinder(settings));
  return candidates.slice(0, limit);
}

export async function namedPlaces() {
  return parseNamedPlaces((await getSettings()).named_places);
}

// The Needs attention strip asks on every page, so it uses a ten-minute copy. Naming or dismissing a spot clears it.
let cached: { at: number; found: Candidate[] } | null = null;
export async function placePromptsForAlerts(): Promise<Candidate[]> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.found;
  const found = await getPlacePrompts(3);
  cached = { at: Date.now(), found };
  return found;
}
export const resetPlacePromptCache = () => { cached = null; };
