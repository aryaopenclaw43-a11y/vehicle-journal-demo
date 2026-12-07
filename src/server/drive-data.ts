import { recordingGaps, type RecordingGap } from "@/lib/replay";
import "server-only";

import { type DriveItem, getDrives } from "./drives";
import { read } from "./db";
import { carId } from "./live";
import { TZ, today } from "./journal-data";

// All reads here are from TeslaMate's tables, as the read-only dashboard role. Nothing is written.

let cache: { at: number; drives: DriveItem[] } | null = null;

/** Every drive since TeslaMate started, newest first. Cached for a minute because several pages need it. */
export async function getAllDrives(fresh = false): Promise<DriveItem[]> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.drives;
  const d = await getDrives("2000-01-01", today());
  cache = { at: Date.now(), drives: d.drives };
  return d.drives;
}

export const localDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const localParts = (d: Date) => {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, weekday: "short", hour: "numeric", hour12: false }).formatToParts(d);
  const wd = p.find((x) => x.type === "weekday")?.value ?? "Sun";
  const hr = Number(p.find((x) => x.type === "hour")?.value ?? 0) % 24;
  return { dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd), hour: hr };
};
export { localParts };

// ---------- one drive ----------

export type Series = {
  /** Seconds since the drive started. */
  t: number[];
  gaps?: RecordingGap[];
  lat: number[];
  lon: number[];
  speed: (number | null)[];
  power: (number | null)[];
  battery: (number | null)[];
  elevation: (number | null)[];
};

export type DriveDetail = {
  drive: DriveItem;
  series: Series;
  seriesStartedAt: number;
  hasElevation: boolean;
  eff: { whKm: number; usual: number; pctBetter: number; score: number; band: string; n: number } | null;
  speeds: { stopped: number; under50: number; mid: number; over90: number; totalSec: number };
  cold: { first10Wh: number; restWh: number; extraPct: number; km10: number } | null;
  startBattery: number | null;
  endBattery: number | null;
};

const band = (t: number) => Math.floor(t / 5) * 5;
const bandName = (b: number) => `${b} to ${b + 5} °C`.replace(/-/g, "−");

export function speedShares(rows: { dt: number; speed: number | null }[]) {
  let stopped = 0;
  let under50 = 0;
  let mid = 0;
  let over90 = 0;
  for (const r of rows) {
    const s = r.speed ?? 0;
    if (s < 1) stopped += r.dt;
    else if (s < 50) under50 += r.dt;
    else if (s <= 90) mid += r.dt;
    else over90 += r.dt;
  }
  return { stopped, under50, mid, over90, totalSec: stopped + under50 + mid + over90 };
}

export async function getDriveDetail(id: number): Promise<DriveDetail | null> {
  const all = await getAllDrives();
  const drive = all.find((d) => d.id === id);
  if (!drive) return null;

  const raw = await read<{ date: Date; lat: number; lon: number; speed: number | null; power: number | null; battery_level: number | null; elevation: number | null; odometer: number | null }>(
    `select date, latitude::float as lat, longitude::float as lon, speed::float as speed, power::float as power,
            battery_level, elevation::float as elevation, odometer::float as odometer
       from positions where drive_id = $1 and car_id = $2 order by date`,
    [id, carId],
  );
  const t0 = raw[0]?.date.getTime() ?? drive.start.getTime();
  const t = raw.map((r) => (r.date.getTime() - t0) / 1000);

  // Time per point, for shares and energy. Gaps over a minute are not counted as driving.
  const dt = raw.map((r, i) => (i < raw.length - 1 ? Math.min(60, (raw[i + 1].date.getTime() - r.date.getTime()) / 1000) : 0));
  const speeds = speedShares(raw.map((r, i) => ({ dt: dt[i], speed: r.speed })));

  // Thin the points sent to the browser to about 600.
  const step = Math.max(1, Math.ceil(raw.length / 600));
  const keep = raw.map((_, i) => i).filter((i) => i % step === 0 || i === raw.length - 1);
  const series: Series = {
    t: keep.map((i) => t[i]),
    gaps: recordingGaps(t),
    lat: keep.map((i) => raw[i].lat),
    lon: keep.map((i) => raw[i].lon),
    speed: keep.map((i) => raw[i].speed),
    power: keep.map((i) => raw[i].power),
    battery: keep.map((i) => raw[i].battery_level),
    elevation: keep.map((i) => raw[i].elevation),
  };
  const hasElevation = series.elevation.filter((e) => e != null).length > 10;

  // Item 28: this drive against your usual for the same temperature band (5 °C steps), weighted by km.
  let eff: DriveDetail["eff"] = null;
  if (drive.whKm != null && drive.temp != null) {
    const b = band(drive.temp);
    const peers = all.filter((d) => d.id !== id && d.whKm != null && d.temp != null && band(d.temp) === b);
    const km = peers.reduce((s, d) => s + d.km, 0);
    if (peers.length >= 3 && km > 0) {
      const usual = peers.reduce((s, d) => s + (d.whKm as number) * d.km, 0) / km;
      const pctBetter = (1 - drive.whKm / usual) * 100;
      eff = { whKm: drive.whKm, usual, pctBetter, score: Math.round(Math.min(100, Math.max(0, 50 + pctBetter * 2.5))), band: bandName(b), n: peers.length };
    }
  }

  // Item 37: for drives that start below 0 °C, energy per km in the first 10 minutes against the rest.
  let cold: DriveDetail["cold"] = null;
  const startTemp = raw.length ? await read<{ t: number | null }>("select outside_temp::float as t from positions where drive_id = $1 and outside_temp is not null order by date limit 1", [id]) : [];
  if ((startTemp[0]?.t ?? drive.temp ?? 99) < 0 && raw.length > 20) cold = coldStart(raw, dt);

  return {
    drive,
    series,
    seriesStartedAt: t0,
    hasElevation,
    eff,
    speeds,
    cold,
    startBattery: raw.find((r) => r.battery_level != null)?.battery_level ?? null,
    endBattery: [...raw].reverse().find((r) => r.battery_level != null)?.battery_level ?? null,
  };
}

export function coldStart(raw: { date: Date; power: number | null; odometer: number | null }[], dt: number[]) {
  const t0 = raw[0].date.getTime();
  let e1 = 0;
  let e2 = 0;
  let i10 = raw.length - 1;
  for (let i = 0; i < raw.length; i++) {
    const inFirst = raw[i].date.getTime() - t0 < 10 * 60_000;
    if (!inFirst && i10 === raw.length - 1) i10 = i;
    const kwh = ((raw[i].power ?? 0) * dt[i]) / 3600;
    if (inFirst) e1 += kwh;
    else e2 += kwh;
  }
  const odo0 = raw[0].odometer;
  const odo10 = raw[i10].odometer;
  const odoN = raw[raw.length - 1].odometer;
  if (odo0 == null || odo10 == null || odoN == null) return null;
  const km1 = odo10 - odo0;
  const km2 = odoN - odo10;
  if (km1 < 0.5 || km2 < 1) return null;
  const first10Wh = (e1 * 1000) / km1;
  const restWh = (e2 * 1000) / km2;
  if (!(restWh > 20)) return null;
  return { first10Wh, restWh, extraPct: (first10Wh / restWh - 1) * 100, km10: km1 };
}

// ---------- item 30: heat map ----------

/** Positions rounded to about 100 m cells, with how often each cell was visited. Keeps the response small. */
export async function getHeat(year: number | null, tag: string | null) {
  return read<{ lat: number; lon: number; n: number }>(
    `select round(p.latitude::numeric, 3)::float as lat, round(p.longitude::numeric, 3)::float as lon, count(*)::int as n
       from positions p
       join drives d on d.id = p.drive_id
       left join journal.drive_tags t on t.drive_id = d.id
      where p.car_id = $1
        and ($2::int is null or extract(year from d.start_date at time zone 'utc' at time zone $4) = $2)
        and ($3::text is null or ($3 = 'none' and t.tag is null) or t.tag = $3)
      group by 1, 2
      order by n desc
      limit 25000`,
    [carId, year, tag, TZ],
  );
}

export async function getYears(): Promise<number[]> {
  const r = await read<{ y: number }>("select distinct extract(year from start_date at time zone 'utc' at time zone $2)::int as y from drives where car_id = $1 order by y desc", [carId, TZ]);
  return r.map((x) => x.y);
}

// ---------- item 36: speed breakdown for a date range ----------

export async function getRangeSpeeds(from: string, to: string) {
  const rows = await read<{ speed: number | null; dt: number }>(
    `select p.speed::float as speed, least(60, extract(epoch from (lead(p.date) over (partition by p.drive_id order by p.date) - p.date)))::float as dt
       from positions p
      where p.car_id = $1 and p.drive_id in (
        select id from drives where car_id = $1
           and (start_date at time zone 'utc' at time zone $4)::date between $2::date and $3::date)`,
    [carId, from, to, TZ],
  );
  return speedShares(rows.filter((r) => r.dt != null));
}

// ---------- item 35: records ----------

export async function getRecords(): Promise<{ label: string; value: string; id: number | null; sub: string; day: string }[]> {
  const all = await getAllDrives();
  const out: { label: string; value: string; id: number | null; sub: string; day: string }[] = [];
  const when = (d: DriveItem) => d.start.toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
  const route = (d: DriveItem) => `${(d.from ?? "?").split(",")[0]} → ${(d.to ?? "?").split(",")[0]}`;
  if (!all.length) return out;
  const longest = [...all].sort((a, b) => b.km - a.km)[0];
  out.push({ label: "Longest drive", value: `${longest.km.toFixed(1)} km`, id: longest.id, day: localDay(longest.start), sub: `${when(longest)} · ${route(longest)}` });
  const eff = all.filter((d) => d.whKm != null);
  if (eff.length) {
    const best = [...eff].sort((a, b) => (a.whKm as number) - (b.whKm as number))[0];
    const worst = [...eff].sort((a, b) => (b.whKm as number) - (a.whKm as number))[0];
    out.push({ label: "Best efficiency", value: `${Math.round(best.whKm as number)} Wh/km`, id: best.id, day: localDay(best.start), sub: `${when(best)} · ${route(best)}` });
    out.push({ label: "Worst efficiency", value: `${Math.round(worst.whKm as number)} Wh/km`, id: worst.id, day: localDay(worst.start), sub: `${when(worst)} · ${route(worst)}` });
  }
  const temps = all.filter((d) => d.temp != null);
  if (temps.length) {
    const cold = [...temps].sort((a, b) => (a.temp as number) - (b.temp as number))[0];
    out.push({ label: "Coldest drive", value: `${Math.round(cold.temp as number)} °C`.replace("-", "−"), id: cold.id, day: localDay(cold.start), sub: `${when(cold)} · ${route(cold)}` });
  }
  const byDay = new Map<string, { km: number; n: number; first: DriveItem }>();
  for (const d of all) {
    const k = localDay(d.start);
    const cur = byDay.get(k) ?? { km: 0, n: 0, first: d };
    cur.km += d.km;
    cur.n += 1;
    byDay.set(k, cur);
  }
  const days = [...byDay];
  const kmDay = [...days].sort((a, b) => b[1].km - a[1].km)[0];
  const nDay = [...days].sort((a, b) => b[1].n - a[1].n)[0];
  out.push({ label: "Most km in a day", value: `${kmDay[1].km.toFixed(1)} km`, id: kmDay[1].first.id, day: kmDay[0], sub: `${kmDay[0]} · ${kmDay[1].n} drives` });
  out.push({ label: "Most drives in a day", value: `${nDay[1].n} drives`, id: nDay[1].first.id, day: nDay[0], sub: `${nDay[0]} · ${nDay[1].km.toFixed(1)} km` });
  return out;
}

// ---------- item 31: places visited ----------

export type PlaceStat = { place: string; visits: number; km: number; last: Date };

export async function getPlacesVisited(drives?: DriveItem[]): Promise<PlaceStat[]> {
  const all = drives ?? await getAllDrives();
  const m = new Map<string, PlaceStat>();
  for (const d of all) {
    const name = (d.to ?? "Unknown place").split(",")[0];
    const cur = m.get(name) ?? { place: name, visits: 0, km: 0, last: d.start };
    cur.visits += 1;
    cur.km += d.km;
    if (d.start > cur.last) cur.last = d.start;
    m.set(name, cur);
  }
  return [...m.values()].sort((a, b) => b.visits - a.visits || b.km - a.km);
}

// ---------- item 40: weekly pattern ----------

export async function getWeeklyPattern(drives?: DriveItem[]) {
  const all = drives ?? await getAllDrives();
  const count = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const km = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const d of all) {
    const { dow, hour } = localParts(d.start);
    count[dow][hour] += 1;
    km[dow][hour] += d.km;
  }
  return { count, km, drives: all.length };
}

// ---------- item 37: cold-start summary for Winter ----------

export async function getColdStartSummary(range?: { from: string; to: string }) {
  const all = await getAllDrives();
  const cold = all.filter((d) => d.temp != null && d.temp < 0 && d.km >= 2 &&
    (!range || (localDay(d.start) >= range.from && localDay(d.start) <= range.to))).slice(0, 40);
  const rows: { first10Wh: number; restWh: number; extraPct: number }[] = [];
  for (const d of cold) {
    const raw = await read<{ date: Date; power: number | null; odometer: number | null }>(
      "select date, power::float as power, odometer::float as odometer from positions where drive_id = $1 and car_id = $2 order by date",
      [d.id, carId],
    );
    if (raw.length < 20) continue;
    const dt = raw.map((r, i) => (i < raw.length - 1 ? Math.min(60, (raw[i + 1].date.getTime() - r.date.getTime()) / 1000) : 0));
    const c = coldStart(raw, dt);
    if (c) rows.push(c);
  }
  if (!rows.length) return null;
  const avg = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0) / rows.length;
  return { n: rows.length, first10Wh: avg((r) => r.first10Wh), restWh: avg((r) => r.restWh), extraPct: avg((r) => r.extraPct) };
}
