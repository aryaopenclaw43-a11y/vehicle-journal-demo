import "server-only";

import { read } from "./db";
import { getSettings, sNum } from "./journal-data";
import { carId } from "./live";
import { averageTemps, weatherNow } from "./weather";

// 5 °C bands from the warmest seen down to -40 °C. Band "b" covers b <= t < b+5.
const LOWEST = -40;
const bandOf = (t: number) => Math.floor(t / 5) * 5;
const bandName = (b: number) => (b < 0 && b + 5 <= 0 ? `${b + 5} to ${b} °C` : `${b} to ${b + 5} °C`).replace(/-/g, "−");
const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const ROUGH_BELOW = 5;

export async function getWinter() {
  const [settings, [car], drives, charges, nights, now] = await Promise.all([
    getSettings(),
    read<{ efficiency: number }>("select efficiency::float as efficiency from cars where id = $1", [carId]),
    read<{ km: number; srange: number; erange: number; temp: number }>(
      `select distance::float as km, start_rated_range_km::float as srange, end_rated_range_km::float as erange,
              outside_temp_avg::float as temp
         from drives
        where car_id = $1 and distance >= 3 and outside_temp_avg is not null
          and start_rated_range_km is not null and end_rated_range_km is not null`,
      [carId],
    ),
    read<{ added: number; s: number; e: number }>(
      `select charge_energy_added::float as added, start_battery_level as s, end_battery_level as e
         from charging_processes
        where car_id = $1 and end_date is not null and end_battery_level - start_battery_level >= 20 and charge_energy_added > 0`,
      [carId],
    ),
    // Overnight parks: last drive ending 17:00-03:00, next drive starting 05:00-12:00, 6+ hours apart.
    read<{ park: Date; leave: Date; pct_park: number | null; pct_leave: number | null; charged: boolean; plugged: boolean | null }>(
      `with d as (
         select d.start_date, d.end_date,
                sp.battery_level as start_pct, ep.battery_level as end_pct,
                lead(d.start_date) over w as next_start,
                lead(sp.battery_level) over w as next_pct
           from drives d
           left join positions sp on sp.id = d.start_position_id
           left join positions ep on ep.id = d.end_position_id
          where d.car_id = $1 and d.distance >= 0.2
         window w as (order by d.start_date)
       )
       select d.end_date as park, d.next_start as leave, d.end_pct as pct_park, d.next_pct as pct_leave,
              exists (select 1 from charging_processes c
                       where c.car_id = $1 and c.start_date < d.next_start and coalesce(c.end_date, now() at time zone 'utc') > d.end_date) as charged,
              (select bool_or(p.plugged_in) from journal.plug_events p
                where p.at between (d.end_date at time zone 'utc') - interval '30 minutes' and (d.next_start at time zone 'utc')) as plugged
         from d
        where d.next_start is not null
          and d.next_start - d.end_date >= interval '6 hours'
          and d.next_start - d.end_date <= interval '20 hours'
          and extract(hour from d.end_date at time zone 'utc' at time zone 'UTC') not between 4 and 16
          and extract(hour from d.next_start at time zone 'utc' at time zone 'UTC') between 5 and 11`,
      [carId],
    ),
    weatherNow(),
  ]);

  const eff = car?.efficiency ?? 0.1331;
  const best = sNum(settings, "mild_best_wh_km", 142) ?? 142;

  // Usable battery energy: energy added divided by the % it added. Median of decent-sized charges.
  const usableSamples = charges.map((c) => c.added / ((c.e - c.s) / 100)).filter((v) => v > 30 && v < 90);
  const usableKwh = median(usableSamples);

  // Wh/km per drive, from the drop in rated range (battery side).
  const perDrive = drives
    .map((d) => ({ temp: d.temp, wh: ((d.srange - d.erange) * eff * 1000) / d.km }))
    .filter((d) => d.wh >= 60 && d.wh <= 450);

  const warmest = perDrive.length ? Math.max(...perDrive.map((d) => bandOf(d.temp))) : 25;
  const bands = [];
  for (let b = Math.max(warmest, 25); b >= LOWEST; b -= 5) {
    const list = perDrive.filter((d) => bandOf(d.temp) === b).map((d) => d.wh);
    const wh = median(list);
    bands.push({
      band: b,
      name: bandName(b),
      n: list.length,
      wh,
      rough: list.length > 0 && list.length < ROUGH_BELOW,
      rangeKm: wh && usableKwh ? usableKwh / (wh / 1000) : null,
      vsBest: wh ? wh / best - 1 : null,
    });
  }
  const measured = bands.filter((b) => b.wh != null);
  const bestBand = measured.filter((b) => b.n >= ROUGH_BELOW).sort((a, b) => a.wh! - b.wh!)[0] ?? null;

  // Overnight loss by temperature (Open-Meteo while parked).
  const temps = await averageTemps(nights.map((n) => ({ from: n.park, to: n.leave })));
  const overnight = nights
    .map((n, i) => ({
      temp: temps[i],
      loss: n.pct_park != null && n.pct_leave != null ? n.pct_park - n.pct_leave : null,
      hours: (n.leave.getTime() - n.park.getTime()) / 3_600_000,
      kind: n.charged ? ("charged" as const) : n.plugged ? ("plugged" as const) : ("unplugged" as const),
    }))
    .filter((n) => n.temp != null && n.loss != null);
  const nightBands = [...new Set(overnight.map((n) => bandOf(n.temp!)))].sort((a, b) => b - a).map((b) => {
    const u = overnight.filter((n) => n.kind === "unplugged" && bandOf(n.temp!) === b).map((n) => n.loss!);
    const p = overnight.filter((n) => n.kind === "plugged" && bandOf(n.temp!) === b).map((n) => n.loss!);
    return { band: b, name: bandName(b), unplugged: median(u), unpluggedN: u.length, plugged: median(p), pluggedN: p.length };
  });

  const [snaps] = await read<{ n: number; since: Date | null }>(
    "select count(*)::int as n, min(at) as since from journal.vehicle_snapshots",
  );

  return {
    best,
    bestBand,
    usableKwh,
    usableN: usableSamples.length,
    bands,
    drivesUsed: perDrive.length,
    coldestDrive: perDrive.length ? Math.min(...perDrive.map((d) => d.temp)) : null,
    overnight: {
      bands: nightBands.filter((b) => b.unpluggedN + b.pluggedN > 0),
      counted: overnight.filter((n) => n.kind !== "charged").length,
      chargedNights: overnight.filter((n) => n.kind === "charged").length,
      pluggedNights: overnight.filter((n) => n.kind === "plugged").length,
    },
    now,
    logger: { snapshots: snaps?.n ?? 0, since: snaps?.since ?? null },
  };
}
export type Winter = Awaited<ReturnType<typeof getWinter>>;
