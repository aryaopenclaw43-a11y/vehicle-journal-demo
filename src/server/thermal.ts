import "server-only";

import { read } from "./db";
import { TZ } from "./journal-data";

/**
 * Thermal history (work order 7, N1). Only snapshots taken while the car was awake count: while it sleeps, the journal keeps
 * repeating the last reading it heard, so a "cooling overnight" curve drawn from those rows would be invented. Everything here comes
 * from journal.vehicle_snapshots rows with state online, driving or charging and a real cabin and outside temperature.
 */
export type ThermalPoint = { at: string; /** Local date and time, formatted on the server. */ label: string; outside: number; inside: number; preheating: boolean };
export type ThermalHistory = {
  /** Today's first awake reading, else the latest awake reading. */
  latest: (ThermalPoint & { today: boolean }) | null;
  coldest: ThermalPoint | null;
  mildest: ThermalPoint | null;
  /** Awake readings between 18:00 and 09:00 local in the last 20 hours; the time-lapse needs enough of them. */
  night: ThermalPoint[];
  nightEnough: boolean;
  awakeCount: number;
  spanDays: number;
};

const AWAKE = "state in ('online','driving','charging') and inside_temp is not null and outside_temp is not null";

type Row = { at: Date; outside: number; inside: number; pre: boolean | null };
const fmt = (d: Date) => d.toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
const pt = (r: Row): ThermalPoint => ({ at: r.at.toISOString(), label: fmt(r.at), outside: r.outside, inside: r.inside, preheating: r.pre === true });

export async function getThermalHistory(): Promise<ThermalHistory> {
  const [latestRows, todayRows, cold, mild, stats, night] = await Promise.all([
    read<Row>(`select at, outside_temp::float as outside, inside_temp::float as inside, is_preconditioning as pre from journal.vehicle_snapshots where ${AWAKE} order by at desc limit 1`),
    read<Row>(
      `select at, outside_temp::float as outside, inside_temp::float as inside, is_preconditioning as pre from journal.vehicle_snapshots
        where ${AWAKE} and (at at time zone $1)::date = (now() at time zone $1)::date order by at limit 1`,
      [TZ],
    ),
    read<Row>(`select at, outside_temp::float as outside, inside_temp::float as inside, is_preconditioning as pre from journal.vehicle_snapshots where ${AWAKE} order by outside_temp, at limit 1`),
    read<Row>(`select at, outside_temp::float as outside, inside_temp::float as inside, is_preconditioning as pre from journal.vehicle_snapshots where ${AWAKE} order by outside_temp desc, at limit 1`),
    read<{ n: string; days: string }>(`select count(*)::text as n, coalesce(extract(epoch from (max(at) - min(at))) / 86400, 0)::text as days from journal.vehicle_snapshots where ${AWAKE}`),
    read<Row>(
      `select at, outside_temp::float as outside, inside_temp::float as inside, is_preconditioning as pre from journal.vehicle_snapshots
        where ${AWAKE} and at > now() - interval '20 hours'
          and (extract(hour from at at time zone $1) >= 18 or extract(hour from at at time zone $1) < 9)
        order by at`,
      [TZ],
    ),
  ]);
  const today = todayRows[0];
  const latest = today ? { ...pt(today), today: true } : latestRows[0] ? { ...pt(latestRows[0]), today: false } : null;
  const nightPts = night.map(pt);
  const spanH = nightPts.length > 1 ? (Date.parse(nightPts[nightPts.length - 1].at) - Date.parse(nightPts[0].at)) / 3_600_000 : 0;
  return {
    latest,
    coldest: cold[0] ? pt(cold[0]) : null,
    mildest: mild[0] ? pt(mild[0]) : null,
    night: nightPts,
    nightEnough: nightPts.length >= 6 && spanH >= 4,
    awakeCount: Number(stats[0]?.n ?? 0),
    spanDays: Number(stats[0]?.days ?? 0),
  };
}
