import "server-only";

import { JUMP_KMH, JUMP_MIN_METRES, energyProblem } from "@/lib/data-doctor";

import { read } from "./db";
import { TZ } from "./journal-data";
import { carId } from "./live";

/**
 * Data doctor (work order 8, item 25, first version): finds odd records, only reads, and never writes TeslaMate's tables.
 * One kind has a fix the owner can confirm today: a drive TeslaMate gave no place name for. The rest are findings with the reason,
 * because the pages that use them do not read overrides yet; they say so instead of offering a button that would do nothing.
 */
export type Section<T> = { ok: true; items: T[]; total: number } | { ok: false };

export type NamelessDrive = { id: number; when: string; km: number; needsStart: boolean; needsEnd: boolean; suggestStart: string | null; suggestEnd: string | null };
export type OddCharge = { id: number; when: string; kwh: number | null; problem: string };
export type CloseAddresses = { a: string; b: string; metres: number };
export type Jump = { drive: number; when: string; metres: number; kmh: number };
export type MadeFix = { driveId: number; when: string; start: string | null; end: string | null };

const LIMIT = 20;
const guard = async <T>(run: () => Promise<{ items: T[]; total: number }>): Promise<Section<T>> => {
  try {
    return { ok: true, ...(await run()) };
  } catch (error) {
    console.error("[data doctor]", (error as Error).message);
    return { ok: false };
  }
};
const when = (d: Date) => d.toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });

/** Completed drives whose start or end has no address, geofence or confirmed name. */
const namelessDrives = () => guard<NamelessDrive>(async () => {
  const rows = await read<{ id: number; start: Date; km: number; no_start: boolean; no_end: boolean; s_name: string | null; e_name: string | null; total: number }>(
    `with base as (
       select d.id, d.start_date, d.distance::float as km, d.start_position_id, d.end_position_id,
              (d.start_address_id is null and d.start_geofence_id is null and po.start_name is null) as no_start,
              (d.end_address_id is null and d.end_geofence_id is null and po.end_name is null) as no_end
         from drives d left join journal.drive_place_overrides po on po.drive_id = d.id
        where d.car_id = $1 and d.end_date is not null and d.distance >= 0.2 and d.start_date > now() - interval '400 days')
     select b.id, b.start_date as start, b.km, b.no_start, b.no_end, count(*) over ()::int as total,
            (select coalesce(a.name, nullif(concat_ws(' ', a.house_number, a.road), ''), a.city) from addresses a, positions p
              where p.id = b.start_position_id and abs(a.latitude - p.latitude) < 0.0012 and abs(a.longitude - p.longitude) < 0.002
              order by power(a.latitude - p.latitude, 2) + power((a.longitude - p.longitude) * cos(radians(p.latitude)), 2) limit 1) as s_name,
            (select coalesce(a.name, nullif(concat_ws(' ', a.house_number, a.road), ''), a.city) from addresses a, positions p
              where p.id = b.end_position_id and abs(a.latitude - p.latitude) < 0.0012 and abs(a.longitude - p.longitude) < 0.002
              order by power(a.latitude - p.latitude, 2) + power((a.longitude - p.longitude) * cos(radians(p.latitude)), 2) limit 1) as e_name
       from base b where b.no_start or b.no_end order by b.start_date desc limit ${LIMIT}`,
    [carId],
  );
  return {
    total: rows[0]?.total ?? 0,
    items: rows.map((r) => ({ id: r.id, when: when(r.start), km: r.km, needsStart: r.no_start, needsEnd: r.no_end, suggestStart: r.no_start ? r.s_name : null, suggestEnd: r.no_end ? r.e_name : null })),
  };
});

/** Charging sessions whose energy cannot be right (same limits as the nightly audit). */
const oddCharges = () => guard<OddCharge>(async () => {
  const rows = await read<{ id: number; end: Date; kwh: number | null; s: number | null; e: number | null }>(
    `select id, coalesce(end_date, start_date) as end, charge_energy_added::float as kwh, start_battery_level as s, end_battery_level as e
       from charging_processes where car_id = $1 order by start_date desc`, [carId],
  );
  const odd = rows.flatMap((r) => {
    const problem = energyProblem({ kwh: r.kwh, startPct: r.s, endPct: r.e });
    return problem ? [{ id: r.id, when: when(r.end), kwh: r.kwh, problem }] : [];
  });
  return { total: odd.length, items: odd.slice(0, LIMIT) };
});

/** Addresses TeslaMate saved as separate places that are within 30 metres of each other. */
const closeAddresses = () => guard<CloseAddresses>(async () => {
  const rows = await read<{ a: string; b: string; metres: number; total: number }>(
    `select coalesce(x.name, nullif(concat_ws(' ', x.house_number, x.road), ''), x.city, 'Unnamed') as a,
            coalesce(y.name, nullif(concat_ws(' ', y.house_number, y.road), ''), y.city, 'Unnamed') as b,
            (111320 * sqrt(power(x.latitude - y.latitude, 2) + power((x.longitude - y.longitude) * cos(radians(x.latitude)), 2)))::float as metres,
            count(*) over ()::int as total
       from addresses x join addresses y on x.id < y.id and abs(x.latitude - y.latitude) < 0.00035 and abs(x.longitude - y.longitude) < 0.0005
      where 111320 * sqrt(power(x.latitude - y.latitude, 2) + power((x.longitude - y.longitude) * cos(radians(x.latitude)), 2)) < 30
      order by metres limit ${LIMIT}`,
  );
  return { total: rows[0]?.total ?? 0, items: rows.map(({ a, b, metres }) => ({ a, b, metres })) };
});

/** Positions in the last 120 days that are far and fast from the one before them within a drive. */
const gpsJumps = () => guard<Jump>(async () => {
  const rows = await read<{ drive: number; at: Date; metres: number; kmh: number; total: number }>(
    `with p as (
       select drive_id, date, latitude::float as lat, longitude::float as lon,
              lag(latitude::float) over w as plat, lag(longitude::float) over w as plon, lag(date) over w as pdate
         from positions where car_id = $1 and drive_id is not null and date > now() - interval '120 days'
       window w as (partition by drive_id order by date)),
     m as (
       select drive_id, date, 111320 * sqrt(power(lat - plat, 2) + power((lon - plon) * cos(radians(lat)), 2)) as metres,
              extract(epoch from date - pdate) as seconds from p where plat is not null)
     select drive_id as drive, date as at, metres::float, (metres / nullif(seconds, 0) * 3.6)::float as kmh, count(*) over ()::int as total
       from m where metres >= ${JUMP_MIN_METRES} and metres / nullif(seconds, 0) * 3.6 >= ${JUMP_KMH}
      order by date desc limit ${LIMIT}`,
    [carId],
  );
  return { total: rows[0]?.total ?? 0, items: rows.map((r) => ({ drive: r.drive, when: when(r.at), metres: r.metres, kmh: r.kmh })) };
});

/** Names the owner has confirmed, with the drive's date, so each can be undone. */
const madeFixes = () => guard<MadeFix>(async () => {
  const rows = await read<{ drive_id: number; start_name: string | null; end_name: string | null; start: Date | null }>(
    `select po.drive_id, po.start_name, po.end_name, d.start_date as start
       from journal.drive_place_overrides po left join drives d on d.id = po.drive_id order by po.created_at desc limit 50`,
  );
  return { total: rows.length, items: rows.map((r) => ({ driveId: r.drive_id, when: r.start ? when(r.start) : "Drive no longer recorded", start: r.start_name, end: r.end_name })) };
});

export async function runDoctor() {
  const [nameless, charges, places, jumps, fixes] = await Promise.all([namelessDrives(), oddCharges(), closeAddresses(), gpsJumps(), madeFixes()]);
  return { nameless, charges, places, jumps, fixes };
}
