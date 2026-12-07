import "server-only";

import { read, writeTx } from "./db";
import { carId } from "./live";

// Local equirectangular grid around Demo region. Measurements are estimates between
// saved samples; omit intervals over 30 seconds and do not fill absent readings.
type Cell = { drive_id: number; x: number; y: number; first_at: Date; last_at: Date; passage: number; mean_speed: number | null; estimated_net_kwh: number | null };
type Track = { drive_id: number; first_x: number | null; first_y: number | null; last_x: number | null; last_y: number | null; profile: unknown; cells: Cell[] };

export async function indexTrackBatch() {
  const tracks = await read<Track>(`
    with pending as materialized (
      select d.id, d.start_date, d.end_date from drives d
      where d.car_id = $1 and d.end_date is not null
        and not exists (select 1 from journal.indexed_tracks t where t.drive_id = d.id)
      order by d.start_date, d.id limit 24
    ), samples as (
      select d.id as drive_id, p.date,
        floor((p.longitude + 0.006) * 111195 * cos(radians(0.006)) / 40)::int as x,
        floor((p.latitude - 0.006) * 111195 / 40)::int as y,
        p.speed, p.power, p.outside_temp,
        lead(p.speed) over w as next_speed,
        (row_number() over w)::int as passage,
        extract(epoch from lead(p.date) over w - p.date)::float as dt
      from pending d join positions p on p.drive_id = d.id and p.car_id = $1 and p.date between d.start_date and d.end_date
      window w as (partition by d.id order by p.date, p.id)
    ), cells as (
      select drive_id, x, y, min(date) at time zone 'UTC' as first_at, max(date) at time zone 'UTC' as last_at,
        min(passage) as passage,
        sum(speed * dt) filter (where dt > 0 and dt <= 30 and speed is not null)
          / nullif(sum(dt) filter (where dt > 0 and dt <= 30 and speed is not null), 0) as mean_speed,
        sum(power * dt / 3600) filter (where dt > 0 and dt <= 30 and power is not null) as estimated_net_kwh
      from samples group by drive_id, x, y
    ), profiles as (
      select drive_id, jsonb_build_object(
        'speed_s', sum(dt) filter (where speed is not null),
        'speed_area', sum(speed * dt),
        'fast_s', coalesce(sum(dt) filter (where speed >= 90), 0),
        'accel_s', sum(dt) filter (where dt >= 1 and speed is not null and next_speed is not null),
        'hard_s', coalesce(sum(dt) filter (where dt >= 1 and (next_speed - speed) / (3.6 * dt) >= 2), 0),
        'used', sum(greatest(power, 0) * dt) filter (where power is not null),
        'recovered', sum(greatest(-power::int, 0) * dt) filter (where power is not null),
        'temp_s', sum(dt) filter (where outside_temp is not null),
        'cold_s', coalesce(sum(dt) filter (where outside_temp < 0), 0)
      ) as profile
      from samples where dt > 0 and dt <= 30 group by drive_id
    ), ends as (
      select drive_id, (array_agg(x order by passage))[1] as first_x, (array_agg(y order by passage))[1] as first_y,
        (array_agg(x order by passage desc))[1] as last_x, (array_agg(y order by passage desc))[1] as last_y
      from samples group by drive_id
    ), grouped as (
      select drive_id, jsonb_agg(to_jsonb(cells) order by passage) as cells from cells group by drive_id
    )
    select d.id as drive_id, first_x, first_y, last_x, last_y, profile, coalesce(cells, '[]') as cells
    from pending d left join ends e on e.drive_id = d.id left join grouped g on g.drive_id = d.id left join profiles p on p.drive_id = d.id
  `, [carId]);
  if (!tracks.length) return 0;
  await writeTx(async (q) => {
    await q(`insert into journal.indexed_tracks(drive_id, first_x, first_y, last_x, last_y, profile)
      select drive_id, first_x, first_y, last_x, last_y, profile
      from jsonb_to_recordset($1) as t(drive_id integer, first_x integer, first_y integer, last_x integer, last_y integer, profile jsonb)
      on conflict do nothing`, [JSON.stringify(tracks.map(({ cells: _cells, ...track }) => track))]);
    await q(`insert into journal.track_cells(drive_id, x, y, first_at, last_at, passage, mean_speed, estimated_net_kwh)
      select drive_id, x, y, first_at, last_at, passage, mean_speed, estimated_net_kwh
      from jsonb_to_recordset($1) as c(drive_id integer, x integer, y integer, first_at timestamptz, last_at timestamptz,
        passage integer, mean_speed float, estimated_net_kwh float)
      on conflict do nothing`, [JSON.stringify(tracks.flatMap((t) => t.cells))]);
  });
  return tracks.length;
}
