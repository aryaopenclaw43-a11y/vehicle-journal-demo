import "server-only";

import { read } from "./db";
import { getDailyKm, getSettings, sNum, sStr, TZ, today } from "./journal-data";
import { carId } from "./live";

const DAY = 86_400_000;
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const addYears = (day: string, n: number) => `${Number(day.slice(0, 4)) + n}${day.slice(4)}`;

/** Average km per month over the last 90 days, from the odometer (includes km TeslaMate missed). */
export async function drivingPace() {
  const days = await getDailyKm();
  const now = today();
  const from = addDays(now, -89);
  const recent = days.filter((d) => d.day >= from && d.day <= now);
  const first = days[0]?.day ?? now;
  const spanDays = Math.min(90, (Date.parse(now) - Date.parse(first)) / DAY + 1);
  const km = recent.reduce((s, d) => s + d.recorded + d.unrecorded, 0);
  const perMonth = spanDays > 0 ? (km / spanDays) * 30.4375 : 0;

  // Km per calendar month, scaled to a full month when the month is partial.
  const byMonth = new Map<string, { km: number; offline: number }>();
  for (const d of days) {
    const m = d.day.slice(0, 7);
    const e = byMonth.get(m) ?? { km: 0, offline: 0 };
    e.km += d.recorded + d.unrecorded;
    e.offline += d.offline;
    byMonth.set(m, e);
  }
  const months = [...byMonth].map(([m, e]) => {
    const [y, mo] = m.split("-").map(Number);
    const inMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const firstDay = m === first.slice(0, 7) ? Number(first.slice(8)) : 1;
    const lastDay = m === now.slice(0, 7) ? Number(now.slice(8)) : inMonth;
    const covered = lastDay - firstDay + 1;
    return {
      month: m,
      km: e.km,
      days: covered,
      partial: covered < inMonth,
      // Mostly odometer distance spread over days TeslaMate was offline.
      estimated: e.km > 0 && e.offline / e.km > 0.5,
      perMonth: (e.km / covered) * inMonth,
    };
  });
  return { perMonth, months, spanDays };
}

function regression(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  return { slope, intercept: my - slope * mx };
}

export async function getBattery() {
  const settings = await getSettings();
  const hardKw = sNum(settings, "hard_accel_kw", 150) ?? 150;
  const [readings, odoNow, charges, lowDrops, power, fullParks, pace] = await Promise.all([
    // One reading per day: rated range scaled to 100%, from charges that ended at 90% or more.
    read<{ day: string; km: number; odo: number }>(
      `select (cp.end_date at time zone 'utc' at time zone $2)::date::text as day,
              max(cp.end_rated_range_km / cp.end_battery_level * 100)::float as km,
              max(p.odometer)::float as odo
         from charging_processes cp left join positions p on p.id = cp.position_id
        where cp.car_id = $1 and cp.end_battery_level >= 90 and cp.end_rated_range_km is not null
        group by 1 order by 1`,
      [carId, TZ],
    ),
    read<{ odo: number }>("select max(end_km)::float as odo from drives where car_id = $1", [carId]),
    read<{ kwh: number; kw: number | null; temp: number | null; day: string }>(
      `select coalesce(cp.charge_energy_added, 0)::float as kwh,
              (select max(charger_power) from charges where charging_process_id = cp.id)::float as kw,
              cp.outside_temp_avg::float as temp,
              (cp.start_date at time zone 'utc' at time zone $2)::date::text as day
         from charging_processes cp where cp.car_id = $1 and cp.end_date is not null`,
      [carId, TZ],
    ),
    read<{ day: string; pct: number }>(
      `select distinct on ((d.end_date at time zone 'utc' at time zone $2)::date)
              (d.end_date at time zone 'utc' at time zone $2)::date::text as day, p.battery_level as pct
         from drives d join positions p on p.id = d.end_position_id
        where d.car_id = $1 and p.battery_level < 10
        order by (d.end_date at time zone 'utc' at time zone $2)::date, p.battery_level`,
      [carId, TZ],
    ),
    read<{ n: number; hard: number }>(
      `select count(*)::int as n, count(*) filter (where power_max >= $2)::int as hard
         from drives where car_id = $1 and distance >= 1`,
      [carId, hardKw],
    ),
    // After a charge to 95%+, hours until the next drive.
    read<{ hours: number }>(
      `select extract(epoch from (coalesce(
                (select min(d.start_date) from drives d where d.car_id = $1 and d.start_date > cp.end_date),
                now() at time zone 'utc') - cp.end_date)) / 3600 as hours
         from charging_processes cp
        where cp.car_id = $1 and cp.end_battery_level >= 95 and cp.end_date is not null`,
      [carId],
    ),
    drivingPace(),
  ]);

  const baseline = sNum(settings, "battery_baseline_km", null) ?? Math.max(...readings.slice(0, 5).map((r) => r.km), 0);
  const odometer = odoNow[0]?.odo ?? 0;
  const points = readings.map((r) => ({ ...r, health: (r.km / baseline) * 100, odo: r.odo ?? odometer }));
  const latest = points.length ? points[points.length - 1] : null;
  // Average the last three readings so one odd charge doesn't move the headline.
  const recent = points.slice(-3);
  const health = recent.length ? recent.reduce((s, p) => s + p.health, 0) / recent.length : null;

  // Trend: health vs odometer. Needs some spread in km to mean anything.
  const fit = regression(points.map((p) => p.odo), points.map((p) => p.health));
  const spreadKm = points.length ? Math.max(...points.map((p) => p.odo)) - Math.min(...points.map((p) => p.odo)) : 0;
  const project = (target: number) => {
    if (!fit || fit.slope >= 0 || spreadKm < 2000) return null;
    const km = (target - fit.intercept) / fit.slope;
    if (!Number.isFinite(km) || km <= odometer) return null;
    const months = pace.perMonth > 0 ? (km - odometer) / pace.perMonth : null;
    return { km, date: months == null ? null : addDays(today(), Math.round(months * 30.4375)) };
  };

  // Tesla Impact Report reference: Model 3/Y lose about 15% by 320,000 km.
  const teslaRef = (km: number) => 100 - (15 * km) / 320_000;

  // Warranty
  const delivery = sStr(settings, "delivery_date", "2030-01-01");
  const wYears = sNum(settings, "warranty_years", 8) ?? 8;
  const wKm = sNum(settings, "warranty_km", 160_000) ?? 160_000;
  const wPct = sNum(settings, "warranty_pct", 70) ?? 70;
  const byDate = addYears(delivery, wYears);
  const kmMonths = pace.perMonth > 0 ? (wKm - odometer) / pace.perMonth : null;
  const byKm = kmMonths == null ? null : addDays(today(), Math.round(kmMonths * 30.4375));
  const warrantyEnd = byKm && byKm < byDate ? { date: byKm, reason: "km" as const } : { date: byDate, reason: "years" as const };

  // Habits (rough). Each part has a share of 100 points.
  const totalKwh = charges.reduce((s, c) => s + c.kwh, 0);
  const fastKwh = charges.filter((c) => (c.kw ?? 0) > 25).reduce((s, c) => s + c.kwh, 0);
  const fastShare = totalKwh > 0 ? fastKwh / totalKwh : 0;
  const longFull = fullParks.filter((p) => p.hours > 24);
  const coldCharges = charges.filter((c) => c.temp != null && c.temp < -10);
  const hardShare = power[0]?.n ? power[0].hard / power[0].n : 0;
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
  const habits = [
    {
      id: "fast",
      label: "Fast charging share",
      value: `${Math.round(fastShare * 100)}% of energy`,
      points: clamp(25 * (1 - Math.max(0, fastShare - 0.2) / 0.4), 25),
      max: 25,
      note: "Under 20% is ideal. Fast charging is fine on trips.",
    },
    {
      id: "full",
      label: "Parked at 95% or more for over a day",
      value: `${longFull.length} ${longFull.length === 1 ? "time" : "times"}`,
      points: clamp(10 - 2 * longFull.length, 10),
      max: 10,
      note: "Matters little for LFP. Tesla says 100% is fine, but drive soon after.",
    },
    {
      id: "low",
      label: "Drops below 10%",
      value: `${lowDrops.length} ${lowDrops.length === 1 ? "day" : "days"}`,
      points: clamp(25 - 5 * lowDrops.length, 25),
      max: 25,
      note: "Very low charge is harder on the battery than a full one.",
    },
    {
      id: "cold",
      label: "Charging below −10 °C",
      value: `${coldCharges.length} ${coldCharges.length === 1 ? "charge" : "charges"}`,
      points: clamp(20 - 4 * coldCharges.length, 20),
      max: 20,
      note: "Let the car warm the battery first with Scheduled Departure.",
    },
    {
      id: "hard",
      label: "Hard acceleration",
      value: `${Math.round(hardShare * 100)}% of drives`,
      points: clamp(20 * (1 - hardShare / 0.3), 20),
      max: 20,
      note: `Drives that peaked above ${hardKw} kW.`,
    },
  ];
  const score = habits.reduce((s, h) => s + h.points, 0);

  const firstDay = points[0]?.day ?? today();
  const roughUntil = addDays(firstDay, 182);

  return {
    hardKw,
    baseline,
    odometer,
    points: points.map((p) => ({ day: p.day, odo: p.odo, km: p.km, health: p.health, tesla: teslaRef(p.odo) })),
    latest,
    health,
    teslaNow: teslaRef(odometer),
    fit: fit ? { perTenThousandKm: fit.slope * 10_000, slope: fit.slope, intercept: fit.intercept } : null,
    spreadKm,
    to80: project(80),
    to70: project(70),
    warranty: { end: warrantyEnd, byDate, byKm, years: wYears, km: wKm, pct: wPct, delivery },
    habits,
    score,
    rough: today() < roughUntil,
    roughUntil,
    pace,
  };
}
export type Battery = Awaited<ReturnType<typeof getBattery>>;
