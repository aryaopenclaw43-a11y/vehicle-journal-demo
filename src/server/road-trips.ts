import "server-only";

import { applyTripEdit, detectRoadTrips, type SavedRoadTrip, summarizeRoadTrip, type TripEdit, type TripPoint } from "@/lib/road-trips";
import { read, write } from "@/server/db";
import { localDay } from "@/server/drive-data";
import { getSettings, sNum } from "@/server/journal-data";
import { carId } from "@/server/live";

type Raw = { id: number; start: Date; end: Date; km: number; fromKm: number | null; toKm: number | null; farthestKm: number | null; recent: boolean };

async function savedRoadTrips() {
  const [row] = await read<{ groups: SavedRoadTrip[]; revision: number }>(
    "select groups, revision from journal.road_trip_edits where car_id = $1", [carId],
  );
  return row ?? { groups: [], revision: 0 };
}

export async function loadRoadTrips() {
  const [settings, edits] = await Promise.all([getSettings().catch(() => null), savedRoadTrips().catch(() => null)]);
  if (!settings) return { eligible: false, available: false, trips: [], edits };
  const latitude = sNum(settings, "home_lat");
  const longitude = sNum(settings, "home_lon");
  const radius = Math.max(0.01, (sNum(settings, "place_radius_m", 300) ?? 300) / 1000);
  // Straight-line distance from home for completed drive tracks, including day trips that return.
  const distance = (alias: "s" | "e" | "p") => `12742 * asin(sqrt(least(1, greatest(0,
    power(sin(radians(${alias}.latitude::float - $2) / 2), 2) +
    cos(radians($2)) * cos(radians(${alias}.latitude::float)) * power(sin(radians(${alias}.longitude::float - $3) / 2), 2)))))`;
  const eligible = latitude != null && longitude != null;
  const ids = [...new Set(edits?.groups.flatMap((group) => group.driveIds))];
  const rows = eligible || ids.length ? await read<Raw>(`
    select d.id, d.start_date as start, d.end_date as end, d.distance::float as km,
      d.start_date >= (now() at time zone 'UTC') - interval '365 days' as recent,
      case when $5 and s.latitude is not null and s.longitude is not null then ${distance("s")} end as "fromKm",
      case when $5 and e.latitude is not null and e.longitude is not null then ${distance("e")} end as "toKm",
      case when $5 then (select max(${distance("p")}) from positions p where p.drive_id = d.id and p.latitude is not null and p.longitude is not null) end as "farthestKm"
    from drives d left join positions s on s.id = d.start_position_id left join positions e on e.id = d.end_position_id
    where d.car_id = $1 and d.end_date is not null and d.distance >= 0.2
      and (($5::boolean and d.start_date >= (now() at time zone 'UTC') - interval '365 days') or d.id = any($4::int[]))
    order by d.start_date, d.id`, [carId, latitude, longitude, ids, eligible]).catch(() => null) : [];
  const drives = (rows ?? []).map((d) => ({ ...d, start: d.start.getTime(), end: d.end.getTime(), startDay: localDay(d.start), endDay: localDay(d.end) }));
  const claimed = new Set(ids);
  const detected = detectRoadTrips(drives.filter((d) => d.recent && eligible), radius).filter((t) => !t.drives.some((d) => claimed.has(d.id)));
  const byId = new Map(drives.map((d) => [d.id, d]));
  const saved = (edits?.groups ?? []).flatMap((group) => {
    const members = group.driveIds.map((id) => byId.get(id));
    return members.length && members.every((d) => d != null) ? [summarizeRoadTrip(members, radius, group.name)] : [];
  });
  const trips = [...detected, ...saved].sort((a, b) => b.drives[0].start - a.drives[0].start || b.drives[0].id - a.drives[0].id);
  return { eligible, available: rows != null, trips, edits };
}

export async function saveRoadTripEdit(id: number, revision: number, edit: TripEdit) {
  const { available, trips, edits } = await loadRoadTrips();
  if (!available || !edits || edits.revision !== revision) return null;
  const result = applyTripEdit(trips, edits.groups, id, edit);
  if (!result) return null;
  const [saved] = await write<{ revision: number }>(
    `insert into journal.road_trip_edits (car_id, revision, groups)
     values ($1, 1, $3::jsonb)
     on conflict (car_id) do update set revision = road_trip_edits.revision + 1, groups = excluded.groups
     where road_trip_edits.revision = $2 returning revision`,
    [carId, revision, JSON.stringify(result.saved)],
  );
  return saved ? result.id : null;
}

export async function loadTripPoints(ids: number[]) {
  if (!ids.length) return [];
  return read<TripPoint>(`
    select drive_id as "driveId", latitude::float as lat, longitude::float as lon
    from (
      select drive_id, latitude, longitude, id, date,
        row_number() over (partition by drive_id order by date, id) as n,
        count(*) over (partition by drive_id) as total
      from positions where car_id = $1 and drive_id = any($2::int[]) and latitude is not null and longitude is not null
    ) samples
    where (n - 1) % greatest(1, ceil(total / 160.0)::int) = 0 or n = total
    order by drive_id, date, id`, [carId, ids]);
}
