import "server-only";

import { read } from "./db";
import {
  type Charge,
  chargeCost,
  getCharges,
  getCostBook,
  getDailyKm,
  getHomeEnergy,
  getPrices,
  getSettings,
  sNum,
  today,
  TZ,
} from "./journal-data";
import { energyModel } from "./money";

export type ChargeRow = Charge & { cost: number; source: ReturnType<typeof chargeCost>["source"]; rate: number | null };

const ym = (day: string) => day.slice(0, 7);

function monthList(first: string, last: string) {
  const out: string[] = [];
  let [y, m] = first.split("-").map(Number);
  const [ly, lm] = last.split("-").map(Number);
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export function monthName(month: string) {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Rough wall energy used to warm the car while plugged in but not charging. From vehicle_snapshots. */
async function warmingEstimate(month: string, warmingKw: number) {
  const rows = await read<{
    at: Date;
    plugged_in: boolean | null;
    charging_state: string | null;
    is_preconditioning: boolean | null;
    is_climate_on: boolean | null;
    outside_temp: number | null;
  }>(
    `select at, plugged_in, charging_state, is_preconditioning, is_climate_on, outside_temp
       from journal.vehicle_snapshots
      where to_char(at at time zone $2, 'YYYY-MM') = $1
      order by at`,
    [month, TZ],
  );
  let warmHours = 0;
  let coldPluggedHours = 0;
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i];
    const hours = Math.min((rows[i + 1].at.getTime() - a.at.getTime()) / 3_600_000, 0.5);
    const idlePlugged = a.plugged_in && a.charging_state !== "Charging";
    if (!idlePlugged) continue;
    if (a.is_preconditioning || a.is_climate_on) warmHours += hours;
    else if ((a.outside_temp ?? 99) < 0) coldPluggedHours += hours;
  }
  const first = rows[0]?.at ?? null;
  return { samples: rows.length, since: first, warmHours, kwh: warmHours * warmingKw, coldPluggedHours, warmingKw };
}

export async function getChargingMonth(requested?: string) {
  const [settings, prices, charges, book, days, entered] = await Promise.all([
    getSettings(),
    getPrices(),
    getCharges(),
    getCostBook(),
    getDailyKm(),
    getHomeEnergy(),
  ]);
  const now = today();
  const months = monthList(charges[0] ? ym(charges[0].day) : ym(now), ym(now));
  const month = requested && months.includes(requested) ? requested : ym(now);

  const rows: ChargeRow[] = charges
    .filter((c) => ym(c.day) === month)
    .map((c) => {
      const r = chargeCost(c, prices, book);
      return { ...c, ...r, rate: c.used > 0 ? r.cost / c.used : null };
    });
  const home = rows.filter((r) => r.atHome);
  const away = rows.filter((r) => !r.atHome);

  const split = (["120 V", "240 V", "DC fast", "other"] as const)
    .map((kind) => {
      const list = home.filter((r) => r.kind === kind);
      return { kind, n: list.length, kwh: list.reduce((s, r) => s + r.used, 0), cost: list.reduce((s, r) => s + r.cost, 0) };
    })
    .filter((s) => s.n > 0);

  // Home kWh entered by hand (Tesla app) for days TeslaMate missed. Priced at the landlord rate on the last day.
  const manual = entered
    .filter((e) => ym(e.end) === month)
    .map((e) => {
      const rate = prices.on("landlord", e.end) ?? 0;
      const overlaps = home.filter((r) => r.day >= e.start && r.day <= e.end).length;
      return { ...e, rate, cost: e.kwh * rate, overlaps };
    });
  const manualKwh = manual.reduce((s, e) => s + e.kwh, 0);
  const manualCost = manual.reduce((s, e) => s + e.cost, 0);

  const recordedKwh = home.reduce((s, r) => s + r.used, 0);
  const homeKwh = recordedKwh + manualKwh;
  const bill = home.reduce((s, r) => s + r.cost, 0) + manualCost;
  const rates = [...new Set([...home.map((r) => prices.on("landlord", r.day)), ...manual.map((e) => e.rate)])].filter(
    (r): r is number => r != null,
  );

  // Km TeslaMate missed this month: an estimate of the charging that wasn't recorded.
  // Days covered by a hand-entered amount are already in the bill, so they're left out.
  const covered = (day: string) => manual.some((e) => day >= e.start && day <= e.end);
  const model = energyModel(days, charges, prices, settings, book);
  const missedKm = days.filter((d) => ym(d.day) === month && !covered(d.day)).reduce((s, d) => s + d.offline, 0);
  const missedKwh = missedKm * model.wallKwhPerKm;

  const warming = await warmingEstimate(month, sNum(settings, "warming_kw", 3) ?? 3);
  const homePlace = charges.find((c) => c.atHome)?.place ?? null;

  return {
    months,
    month,
    isCurrent: month === ym(now),
    home,
    away,
    split,
    manual,
    manualKwh,
    manualCost,
    recordedKwh,
    homeKwh,
    bill,
    rates,
    rateNow: prices.on("landlord", now),
    rateNote: prices.latest.landlord?.note ?? null,
    fastRate: prices.on("fast", now),
    missed: { km: missedKm, kwh: missedKwh, cost: missedKwh * (prices.on("landlord", `${month}-15`) ?? 0) },
    warming,
    homePlace,
  };
}

export type ChargingMonth = Awaited<ReturnType<typeof getChargingMonth>>;
