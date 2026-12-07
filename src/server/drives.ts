import { recordingGaps } from "@/lib/replay";
import "server-only";

import { read } from "./db";
import { getSettings, TZ, today } from "./journal-data";
import { carId } from "./live";
import { placeFinder } from "./place-finder";

export type Period = "today" | "2d" | "1w" | "1m" | "custom";
export const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "2d", label: "2 days" },
  { value: "1w", label: "1 week" },
  { value: "1m", label: "1 month" },
  { value: "custom", label: "Custom" },
];

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const isDay = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Turns the period picker into an inclusive local-date range. */
export function resolvePeriod(p?: string, from?: string, to?: string) {
  const now = today();
  const period = (PERIODS.some((x) => x.value === p) ? p : "1w") as Period;
  if (period === "custom" && isDay(from) && isDay(to)) {
    const [a, b] = from! <= to! ? [from!, to!] : [to!, from!];
    return { period, from: a, to: b };
  }
  const back = { today: 0, "2d": 1, "1w": 6, "1m": 29, custom: 6 }[period];
  return { period: period === "custom" ? ("1w" as Period) : period, from: addDays(now, -back), to: now };
}

export type DriveItem = {
  id: number;
  start: Date;
  end: Date;
  km: number;
  minutes: number;
  from: string | null;
  to: string | null;
  whKm: number | null;
  temp: number | null;
  speedMax: number | null;
  powerMax: number | null;
  tag: string | null;
  tagSource: string | null;
};

export async function getDrives(fromDay: string, toDay: string) {
  const [settings, [car]] = await Promise.all([
    getSettings(),
    read<{ efficiency: number }>("select efficiency::float as efficiency from cars where id = $1", [carId]),
  ]);
  const eff = car?.efficiency ?? 0.1331; // kWh per rated km
  const place = placeFinder(settings);

  const rows = await read<{
    id: number;
    start: Date;
    end: Date;
    km: number;
    minutes: number;
    srange: number | null;
    erange: number | null;
    temp: number | null;
    speed_max: number | null;
    power_max: number | null;
    slat: number | null;
    slon: number | null;
    elat: number | null;
    elon: number | null;
    splace: string | null;
    eplace: string | null;
    tag: string | null;
    source: string | null;
  }>(
    `select d.id, d.start_date as start, d.end_date as end, d.distance::float as km, coalesce(d.duration_min, 0) as minutes,
            d.start_rated_range_km::float as srange, d.end_rated_range_km::float as erange,
            d.outside_temp_avg::float as temp, d.speed_max, d.power_max,
            sp.latitude::float as slat, sp.longitude::float as slon, ep.latitude::float as elat, ep.longitude::float as elon,
            coalesce(sg.name, sa.name, nullif(concat_ws(' ', sa.house_number, sa.road), ''), sa.city) as splace,
            coalesce(eg.name, ea.name, nullif(concat_ws(' ', ea.house_number, ea.road), ''), ea.city) as eplace,
            t.tag, t.source
       from drives d
       left join positions sp on sp.id = d.start_position_id
       left join positions ep on ep.id = d.end_position_id
       left join addresses sa on sa.id = d.start_address_id
       left join addresses ea on ea.id = d.end_address_id
       left join geofences sg on sg.id = d.start_geofence_id
       left join geofences eg on eg.id = d.end_geofence_id
       left join journal.drive_tags t on t.drive_id = d.id
      where d.car_id = $1 and d.end_date is not null and d.distance >= 0.2
        and (d.start_date at time zone 'utc' at time zone $4)::date between $2::date and $3::date
      order by d.start_date desc`,
    [carId, fromDay, toDay, TZ],
  );

  // Names the owner confirmed in Data doctor. A database without that table yet simply has none.
  const fixes = new Map(
    (await read<{ drive_id: number; start_name: string | null; end_name: string | null }>(
      "select drive_id, start_name, end_name from journal.drive_place_overrides where drive_id = any($1::int[])", [rows.map((r) => r.id)],
    ).catch(() => [])).map((f) => [f.drive_id, f]),
  );
  const drives: DriveItem[] = rows.map((r) => {
    let whKm: number | null = null;
    if (r.km >= 3 && r.srange != null && r.erange != null) {
      const v = ((r.srange - r.erange) * eff * 1000) / r.km;
      if (v >= 60 && v <= 450) whKm = v;
    }
    return {
      id: r.id,
      start: r.start,
      end: r.end,
      km: r.km,
      minutes: r.minutes,
      // A name the owner confirmed in Data doctor wins over TeslaMate's own (missing) one.
      from: fixes.get(r.id)?.start_name ?? place(r.slat, r.slon) ?? r.splace,
      to: fixes.get(r.id)?.end_name ?? place(r.elat, r.elon) ?? r.eplace,
      whKm,
      temp: r.temp,
      speedMax: r.speed_max,
      powerMax: r.power_max,
      tag: r.tag,
      tagSource: r.source,
    };
  });

  // Km per local day, including days with no driving.
  const perDay = new Map<string, number>();
  for (let d = fromDay; d <= toDay; d = addDays(d, 1)) perDay.set(d, 0);
  for (const d of drives) {
    const day = d.start.toLocaleDateString("en-CA", { timeZone: TZ });
    perDay.set(day, (perDay.get(day) ?? 0) + d.km);
  }
  const days = [...perDay].map(([day, km]) => ({ day, km }));
  const totalKm = drives.reduce((s, d) => s + d.km, 0);
  const withWh = drives.filter((d) => d.whKm != null);
  const avgWh = withWh.length ? withWh.reduce((s, d) => s + d.whKm! * d.km, 0) / withWh.reduce((s, d) => s + d.km, 0) : null;

  return { drives, days, totalKm, avgWh, drivingDays: days.filter((d) => d.km > 0).length };
}

/** Route points for one drive, thinned to at most ~500 points. */
export async function getRoute(driveId: number) {
  const pts = await read<{ lat: number; lon: number }>(
    `select latitude::float as lat, longitude::float as lon from positions
      where drive_id = $1 and car_id = $2 order by date`,
    [driveId, carId],
  );
  const step = Math.max(1, Math.ceil(pts.length / 500));
  const out = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  return out.map((p) => [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5] as [number, number]);
}

/** Every saved point of a drive with its time in seconds from the start, for the 3D replay (thinned only past 12,000 points). */
export async function getTrack(driveId: number) {
  const pts = await read<{ date: Date; lat: number; lon: number }>(
    `select date, latitude::float as lat, longitude::float as lon from positions
      where drive_id = $1 and car_id = $2 order by date`,
    [driveId, carId],
  );
  const step = Math.max(1, Math.ceil(pts.length / 12000));
  const out = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  const t0 = out[0]?.date.getTime() ?? 0;
  return {
    t: out.map((p) => (p.date.getTime() - t0) / 1000),
    gaps: recordingGaps(pts.map((p) => (p.date.getTime() - t0) / 1000)),
    lon: out.map((p) => Number.isFinite(p.lon) ? Math.round(p.lon * 1e6) / 1e6 : p.lon),
    lat: out.map((p) => Number.isFinite(p.lat) ? Math.round(p.lat * 1e6) / 1e6 : p.lat),
  };
}

export async function getLatestCompletedDrive() {
  const [drive] = await read<{ id: number; start: Date; minutes: number | null }>(
    `select id, start_date as start, duration_min as minutes
       from drives where car_id = $1 and end_date is not null
       order by start_date desc, id desc limit 1`,
    [carId],
  );
  return drive ?? null;
}
