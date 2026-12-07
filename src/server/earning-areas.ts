import "server-only";

import { cache } from "react";
import { read } from "./db";
import { carId } from "./live";
import { TZ } from "./journal-data";
import { getEarningRows, share } from "./uber";
import { median } from "./route-library";

type Point = { lon: number; lat: number };
type Trip = Point & {
  id: number; day: string; hour: number; km: number; minutes: number; shift: number | null;
  end_lat: number; end_lon: number; wait_min: number | null;
  parking: boolean;
};
const latM = 111195;
const lonM = latM * Math.cos(0.006 * Math.PI / 180);
function cell(lat: number, lon: number, width: number) {
  const x = Math.floor((lon + 0.006) * lonM / width);
  const y = Math.floor((lat - 0.006) * latM / width);
  return { id: `${x}:${y}`, lat: 0.006 + (y + 0.5) * width / latM, lon: -0.006 + (x + 0.5) * width / lonM };
}

export const earningAreas = cache(async () => {
  const [trips, entries] = await Promise.all([
    read<Trip>(`
      with assigned as (
        select d.id, d.start_date, d.end_date, d.start_position_id, d.end_position_id, d.distance::float as km,
               extract(epoch from d.end_date - d.start_date)::float / 60 as minutes,
               t.tag = 'uber' as uber, case when s.n = 1 then s.id end as shift
        from drives d left join journal.drive_tags t on t.drive_id = d.id
        left join lateral (
          select min(id) as id, count(*) as n from journal.shifts
          where d.start_date at time zone 'UTC' >= started_at and d.end_date at time zone 'UTC' <= ended_at
        ) s on true
        where d.car_id = $1 and d.end_date is not null
      ), sequenced as (
        select a.*, lead(start_date) over w as next_at, lead(start_position_id) over w as next_pos,
          lead(uber) over w as next_uber
        from assigned a window w as (partition by shift order by start_date, id)
      )
      select d.id, d.km, d.minutes, d.shift,
        (d.start_date at time zone 'UTC' at time zone $2)::date::text as day,
        extract(hour from d.start_date at time zone 'UTC' at time zone $2)::int as hour,
        p.latitude::float as lat, p.longitude::float as lon, e.latitude::float as end_lat, e.longitude::float as end_lon,
        case when d.shift is not null and d.next_uber then extract(epoch from d.next_at - d.end_date)::float / 60 end as wait_min,
        coalesce(e.speed = 0 and n.speed = 0 and abs(e.latitude - n.latitude) < 0.00027 and abs(e.longitude - n.longitude) < 0.00042, false) as parking
      from sequenced d join positions p on p.id = d.start_position_id join positions e on e.id = d.end_position_id
      left join positions n on n.id = d.next_pos
      where d.uber and d.km > 0 and d.minutes > 0 order by d.start_date`, [carId, TZ],
    ),
    getEarningRows(),
  ]);
  const days = Map.groupBy(trips, (trip) => trip.day);
  const allocations = new Map<number, { amount: number; shifts: number }>();
  for (const [day, rows] of days) {
    if (rows.some((trip) => trip.shift == null)) continue;
    const covered = entries.filter((entry) => entry.start <= day && entry.end >= day);
    if (!covered.length) continue;
    const total = covered.reduce((sum, entry) => sum + share(entry, day, day, "amount") + share(entry, day, day, "tips"), 0);
    const mins = rows.reduce((sum, trip) => sum + trip.minutes, 0);
    const km = rows.reduce((sum, trip) => sum + trip.km, 0);
    const shifts = new Set(rows.map((trip) => trip.shift)).size;
    for (const trip of rows) allocations.set(trip.id, { amount: total * (trip.minutes / mins + trip.km / km) / 2, shifts });
  }
  const pickups = new Map<string, { lat: number; lon: number; n: number; hour: number }>();
  const waits = new Map<string, { at: Point; minutes: number[]; shifts: Set<number> }>();
  const rates = new Map<string, { at: Point; total: number; minutes: number; runs: number; shifts: Set<number> }>();
  for (const trip of trips) {
    const at = cell(trip.lat, trip.lon, 250);
    const key = `${at.id}:${trip.hour}`;
    const pickup = pickups.get(key) ?? { lat: at.lat, lon: at.lon, n: 0, hour: trip.hour };
    pickup.n++;
    pickups.set(key, pickup);
    if (trip.shift == null) continue;
    if (trip.parking && trip.wait_min != null && trip.wait_min > 0) {
      const where = cell(trip.end_lat, trip.end_lon, 250);
      const wait = waits.get(where.id) ?? { at: where, minutes: [], shifts: new Set() };
      wait.minutes.push(trip.wait_min);
      wait.shifts.add(trip.shift);
      waits.set(where.id, wait);
    }
    const allocation = allocations.get(trip.id);
    if (!allocation) continue;
    const zone = cell(trip.lat, trip.lon, 1000);
    const rate = rates.get(zone.id) ?? { at: zone, total: 0, minutes: 0, runs: 0, shifts: new Set() };
    rate.total += allocation.amount;
    rate.minutes += trip.minutes;
    rate.runs++;
    rate.shifts.add(trip.shift);
    rates.set(zone.id, rate);
  }
  return {
    pickups: [...pickups.values()],
    waiting: [...waits.values()].map((row) => ({
      ...row.at, shifts: row.shifts.size, count: row.minutes.length,
      median: row.shifts.size >= 3 ? median(row.minutes) : null,
      minutes: row.shifts.size >= 3 ? row.minutes.reduce((a, b) => a + b, 0) : null,
    })),
    zones: [...rates.values()].map((row) => ({
      ...row.at, shifts: row.shifts.size, count: row.runs,
      perHour: row.shifts.size >= 3 ? row.total * 60 / row.minutes : null,
    })),
    shifts: new Set(trips.flatMap((trip) => trip.shift == null ? [] : [trip.shift])).size,
    allocations,
  };
});
