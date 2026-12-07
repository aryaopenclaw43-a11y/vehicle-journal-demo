import "server-only";

import { fitWeatherEfficiency, weatherIndex } from "@/lib/weather-efficiency";

import { read } from "./db";
import { getPrices, getSettings, sNum, TZ, today } from "./journal-data";
import { carId } from "./live";

// Milestone 6 (items 75-82). Everything here only reads. These sit beside the existing battery and winter numbers.

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Least-squares polynomial of degree 2: y = a + b x + c x^2. Needs at least 6 spread-out points. */
function quadratic(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 6) return null;
  const sumPowers = (p: number) => xs.reduce((s, x) => s + x ** p, 0);
  const sumWeightedPowers = (p: number) => xs.reduce((s, x, i) => s + x ** p * ys[i], 0);
  const m = [
    [n, sumPowers(1), sumPowers(2), sumWeightedPowers(0)],
    [sumPowers(1), sumPowers(2), sumPowers(3), sumWeightedPowers(1)],
    [sumPowers(2), sumPowers(3), sumPowers(4), sumWeightedPowers(2)],
  ];
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    [m[i], m[p]] = [m[p], m[i]];
    if (Math.abs(m[i][i]) < 1e-9) return null;
    for (let r = 0; r < 3; r++) {
      if (r === i) continue;
      const f = m[r][i] / m[i][i];
      for (let c = i; c < 4; c++) m[r][c] -= f * m[i][c];
    }
  }
  return { a: m[0][3] / m[0][0], b: m[1][3] / m[1][1], c: m[2][3] / m[2][2] };
}

/** Item 77: Wh/km against outside temperature for every drive over 5 km, with a fitted curve. */
export async function getEfficiencyScatter() {
  const [car] = await read<{ efficiency: number }>("select efficiency::float as efficiency from cars where id = $1", [carId]);
  const eff = car?.efficiency ?? 0.1331;
  const rows = await read<{ temp: number; wh: number; km: number }>(
    `select outside_temp_avg::float as temp,
            ((start_rated_range_km - end_rated_range_km) * $2 * 1000 / distance)::float as wh, distance::float as km
       from drives
      where car_id = $1 and distance > 5 and outside_temp_avg is not null
        and start_rated_range_km is not null and end_rated_range_km is not null`,
    [carId, eff],
  );
  const pts = rows.filter((r) => r.wh >= 60 && r.wh <= 450);
  const fit = quadratic(pts.map((p) => p.temp), pts.map((p) => p.wh));
  const lo = pts.length ? Math.floor(Math.min(...pts.map((p) => p.temp))) : 0;
  const hi = pts.length ? Math.ceil(Math.max(...pts.map((p) => p.temp))) : 0;
  const curve: { x: number; y: number }[] = [];
  if (fit && hi > lo) for (let t = lo; t <= hi; t += Math.max(1, (hi - lo) / 40)) curve.push({ x: t, y: fit.a + fit.b * t + fit.c * t * t });
  const at = (t: number) => (fit ? fit.a + fit.b * t + fit.c * t * t : null);
  return {
    points: pts.map((p) => ({ x: p.temp, y: p.wh, km: p.km })),
    curve,
    lo,
    hi,
    atMinus20: fit && lo <= -15 ? at(-20) : null,
    at0: fit && lo <= 5 && hi >= -5 ? at(0) : null,
    at20: fit && hi >= 15 ? at(20) : null,
  };
}

/** Items 76 and 80: usable pack energy, charging cycles and fast-charge share by month. */
export async function getChargingHealth() {
  const rows = await read<{ month: string; kwh: number; fast: boolean; pct: number }>(
    `select to_char(cp.start_date at time zone 'utc' at time zone $2, 'YYYY-MM') as month,
            coalesce(cp.charge_energy_added, 0)::float as kwh,
            coalesce((select bool_or(c.fast_charger_present) from charges c where c.charging_process_id = cp.id), false) as fast,
            (cp.end_battery_level - cp.start_battery_level)::int as pct
       from charging_processes cp where cp.car_id = $1 and cp.end_date is not null`,
    [carId, TZ],
  );
  const usable = median(rows.filter((r) => r.pct >= 20 && r.kwh > 0).map((r) => r.kwh / (r.pct / 100)).filter((v) => v > 30 && v < 90));
  const total = rows.reduce((s, r) => s + r.kwh, 0);
  const byMonth = new Map<string, { kwh: number; fast: number }>();
  for (const r of rows) {
    const e = byMonth.get(r.month) ?? { kwh: 0, fast: 0 };
    e.kwh += r.kwh;
    if (r.fast) e.fast += r.kwh;
    byMonth.set(r.month, e);
  }
  const months = [...byMonth].sort(([a], [b]) => a.localeCompare(b)).map(([month, e]) => ({ month, share: e.kwh > 0 ? (e.fast / e.kwh) * 100 : 0, kwh: e.kwh, fastKwh: e.fast }));
  return { usable, totalKwh: total, cycles: usable ? total / usable : null, months };
}

/** Item 79: wall energy and cost of preheating while plugged in. Honest about what can be measured. */
export async function getPreheat() {
  const [settings, prices] = await Promise.all([getSettings(), getPrices()]);
  const kw = sNum(settings, "warming_kw", 2) ?? 2;
  const rate = prices.on("landlord", today());
  const rows = await read<{ at: Date; plugged: boolean | null; pre: boolean | null; charging: string | null }>(
    "select at, plugged_in as plugged, is_preconditioning as pre, charging_state as charging from journal.vehicle_snapshots order by at",
  );
  let pluggedH = 0;
  let unpluggedH = 0;
  let samples = 0;
  for (let i = 0; i < rows.length - 1; i++) {
    const r = rows[i];
    if (!r.pre) continue;
    samples++;
    const hours = Math.min(0.5, (rows[i + 1].at.getTime() - r.at.getTime()) / 3_600_000);
    if (r.plugged && r.charging !== "Charging") pluggedH += hours;
    else if (!r.plugged) unpluggedH += hours;
  }
  const since = rows[0]?.at ?? null;
  return { samples, pluggedH, unpluggedH, kw, rate, kwh: pluggedH * kw, cost: rate == null ? null : pluggedH * kw * rate, since, reliable: samples >= 3 };
}

/** Pair an observed start and stop, rejecting sessions with missing samples between the two. */
export async function getPreheatRuns(since: Date) {
  return read<{ minutes: number; temp: number | null }>(`
    with observations as (
      select id, at, outside_temp::float as temp, is_preconditioning as pre,
             lag(at) over samples as previous_at, lag(is_preconditioning) over samples as previous_pre,
             lead(at) over samples as next_at, lead(is_preconditioning) over samples as next_pre
      from journal.vehicle_snapshots where at >= $1
      window samples as (order by at, id)
    ), periods as (
      select *, count(*) filter (where pre is not true) over (order by at, id rows unbounded preceding) as period
      from observations
    ), runs as (
      select min(at) as started, max(next_at) as stopped,
             (array_agg(temp order by at, id))[1] as temp,
             (array_agg(previous_pre order by at, id))[1] as before_run,
             (array_agg(next_pre order by at desc, id desc))[1] as after_run,
             bool_and(coalesce(
               at - previous_at <= interval '30 minutes' and next_at - at <= interval '30 minutes', false
             )) as observed
      from periods where pre is true group by period
    )
    select (extract(epoch from stopped - started) / 60)::float as minutes, temp from runs
    where before_run is false and after_run is false and observed
      and stopped > started and stopped - started <= interval '60 minutes'
    order by started`, [since]);
}

/** Item 78: winter-like against summer-like driving, side by side, from the same drives. */
export async function getSeasonCompare() {
  const [car] = await read<{ efficiency: number }>("select efficiency::float as efficiency from cars where id = $1", [carId]);
  const eff = car?.efficiency ?? 0.1331;
  const rows = await read<{ temp: number; wh: number; km: number }>(
    `select outside_temp_avg::float as temp,
            ((start_rated_range_km - end_rated_range_km) * $2 * 1000 / distance)::float as wh, distance::float as km
       from drives
      where car_id = $1 and distance >= 3 and outside_temp_avg is not null
        and start_rated_range_km is not null and end_rated_range_km is not null`,
    [carId, eff],
  );
  const ok = rows.filter((r) => r.wh >= 60 && r.wh <= 450);
  const [pack] = await read<{ kwh: number | null }>(
    `select percentile_cont(0.5) within group (order by charge_energy_added / ((end_battery_level - start_battery_level) / 100.0))::float as kwh
       from charging_processes where car_id = $1 and end_date is not null and end_battery_level - start_battery_level >= 20 and charge_energy_added > 0`,
    [carId],
  );
  // Fair comparison (item 92): the same straight-line fit as Car > Energy, on these drives; 100 is normal for the weather.
  const fit = fitWeatherEfficiency(ok.map((r) => ({ km: r.km, temp: r.temp, whKm: r.wh })));
  const side = (name: string, test: (t: number) => boolean) => {
    const list = ok.filter((r) => test(r.temp));
    const wh = median(list.map((r) => r.wh));
    const scores = fit ? list.flatMap((r) => { const v = weatherIndex(fit, { km: r.km, temp: r.temp, whKm: r.wh }); return v == null ? [] : [v]; }) : [];
    const index = scores.length ? scores.reduce((s, v) => s + v, 0) / scores.length : null;
    return { name, n: list.length, km: list.reduce((s, r) => s + r.km, 0), wh, index, rangeKm: wh && pack?.kwh ? pack.kwh / (wh / 1000) : null, temp: median(list.map((r) => r.temp)) };
  };
  return { winter: side("Winter-like (below 5 °C)", (t) => t < 5), summer: side("Summer-like (15 °C and above)", (t) => t >= 15) };
}

/** Item 82: when the 7-day average temperature crossed 7 °C, and which way. */
export async function getTireSeason() {
  const rows = await read<{ day: string; t: number }>(
    `select (at at time zone $1)::date::text as day, avg(temp_c)::float as t
       from journal.weather_hourly where at <= now()
      group by 1 order by 1`,
    [TZ],
  );
  const avg7: { day: string; v: number }[] = [];
  for (let i = 6; i < rows.length; i++) avg7.push({ day: rows[i].day, v: rows.slice(i - 6, i + 1).reduce((s, r) => s + r.t, 0) / 7 });
  let cross: { day: string; to: "winter" | "summer" } | null = null;
  for (let i = 1; i < avg7.length; i++) {
    const a = avg7[i - 1].v;
    const b = avg7[i].v;
    if (a >= 7 && b < 7) cross = { day: avg7[i].day, to: "winter" };
    else if (a < 7 && b >= 7) cross = { day: avg7[i].day, to: "summer" };
  }
  return { cross, now: avg7.length ? avg7[avg7.length - 1].v : null };
}
