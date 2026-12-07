import "server-only";

import { read } from "./db";
import { TZ } from "./journal-data";
import { carId } from "./live";
import { getAllDrives, localDay } from "./drive-data";

const latMetres = 111195;
const lonMetres = latMetres * Math.cos(0.006 * Math.PI / 180);
export const cellPoint = (x: number, y: number): [number, number] => [
  -0.006 + (x + 0.5) * 40 / lonMetres, 0.006 + (y + 0.5) * 40 / latMetres,
];

export type StreetMode = "traffic" | "energy" | "stops" | "explored";
type Row = { x: number; y: number; passes: number; speed: number | null; kwh: number | null; km: number | null; stopped: number | null; first: string; newest: string; distinct_cells: number };

export async function streetCells(mode: StreetMode, hour: number | null, weekday: number | null, temp: number | null, drive?: number) {
  const rows = await read<Row>(`
    with matching as materialized (
      select id,start_date,end_date from drives
      where car_id = $1 and end_date is not null
        and ($2::int is null or extract(hour from start_date at time zone 'UTC' at time zone $6) = $2)
        and ($3::int is null or extract(isodow from start_date at time zone 'UTC' at time zone $6) = $3)
        and ($4::int is null or outside_temp_avg < $4)
        and ($5::int is null or id = $5)
    ), samples as (
      select d.id, p.date, p.power, p.speed,
        floor((p.longitude + 0.006) * 111195 * cos(radians(0.006)) / 40)::int as x,
        floor((p.latitude - 0.006) * 111195 / 40)::int as y,
        extract(epoch from lead(p.date) over w - p.date)::float as dt
      from matching d join positions p on p.drive_id = d.id and p.car_id = $1 and p.date between d.start_date and d.end_date
      window w as (partition by d.id order by p.date, p.id)
    ), stats as (
      select x,y,count(distinct id)::int as passes,
        sum(speed * dt) filter (where speed is not null) / nullif(sum(dt) filter (where speed is not null),0) as speed,
        sum(power * dt / 3600) filter (where power is not null and speed is not null) as kwh,
        sum(speed * dt / 3600) filter (where power is not null and speed is not null) as km,
        sum(dt) filter (where speed = 0) / 60 as stopped,
        (min(date) at time zone 'UTC' at time zone $6)::date::text as first,
        (max(date) at time zone 'UTC' at time zone $6)::date::text as newest
      from samples where dt > 0 and dt <= 30 group by x,y
    )
    select *, count(*) over ()::int as distinct_cells from stats
    where passes >= (case when $5::int is not null or $7 = 'explored' then 1 else 3 end)
      and ($7 <> 'energy' or km >= 0.02)
      and ($7 <> 'stops' or stopped > 0)
    order by case when $7 = 'energy' then kwh / nullif(km,0)
      when $7 = 'stops' then stopped else passes end desc nulls last,x,y
    limit $8`, [carId, hour, weekday, temp, drive ?? null, TZ, mode, drive ? 3 : 1400]);
  return {
    count: rows[0]?.distinct_cells ?? 0,
    cells: rows.map((row) => ({
      ...row, id: `${row.x}:${row.y}`, location: cellPoint(row.x, row.y),
      intensity: row.kwh == null || row.km == null || row.km <= 0 ? null : row.kwh / row.km * 1000,
    })),
  };
}

export function streetRuns(x: number, y: number) {
  return read<{ id: number; day: string; mean_speed: number | null; estimated_net_kwh: number | null }>(
    `select d.id, (c.first_at at time zone $4)::date::text as day, c.mean_speed, c.estimated_net_kwh
     from journal.track_cells c join drives d on d.id = c.drive_id
     where d.car_id = $1 and c.x = $2 and c.y = $3 and c.deleted_at is null order by c.first_at`, [carId, x, y, TZ],
  );
}

export async function visitedPlaces() {
  const [drives, coords] = await Promise.all([
    getAllDrives(),
    read<{ id: number; lat: number; lon: number }>(`select d.id, p.latitude::float as lat, p.longitude::float as lon from drives d
      join positions p on p.id = d.end_position_id where d.car_id = $1 and d.end_date is not null`, [carId]),
  ]);
  const locations = new Map(coords.map(({ id, lat, lon }) => [id, [lon, lat] as const]));
  const groups = Map.groupBy(drives.filter((drive) => drive.to && locations.has(drive.id)), (drive) => drive.to!);
  return [...groups].map(([name, runs]) => {
    const first = runs.reduce((a, b) => a.end < b.end ? a : b);
    const at = locations.get(first.id)!;
    return { name, first: localDay(first.end), at, visits: runs.length };
  }).sort((a, b) => a.first.localeCompare(b.first) || a.name.localeCompare(b.name));
}

/**
 * Weekly street totals (work order 8, item 64 and the Explored map): how many 40 m street cells were first recorded in each of the last eight weeks (Monday to
 * Sunday, Demo region time), plus the all-time number of cells. A cell is a 40 m square the car has driven through, not a named street, and the page says so.
 */
export async function newCellWeeks() {
  const rows = await read<{ week: string; cells: number; total: number }>(
    `with first_seen as (
       select c.x, c.y, min(c.first_at) as first_at
       from journal.track_cells c join drives d on d.id = c.drive_id
       where d.car_id = $1 and c.deleted_at is null group by c.x, c.y
     )
     select date_trunc('week', first_at at time zone $2)::date::text as week, count(*)::int as cells,
            (select count(*) from first_seen)::int as total
     from first_seen
     where first_at >= (now() at time zone $2 - interval '8 weeks')
     group by 1 order by 1 desc`,
    [carId, TZ],
  );
  return { weeks: rows.map(({ week, cells }) => ({ week, cells })), total: rows[0]?.total ?? 0 };
}
