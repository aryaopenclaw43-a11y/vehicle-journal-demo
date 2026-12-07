import "server-only";

import { getAllDrives } from "./drive-data";
import { read } from "./db";
import { type Charge, chargeCost, getCharges, getCostBook, getHomeEnergy, getPrices, TZ, today } from "./journal-data";
import { carId } from "./live";
import { streaksWithAway } from "@/lib/away-mode";
import { awayDays } from "./away";

// Everything here only reads. Totals use the same cost rules as the Charging page (chargeCost), so the numbers agree.

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export type CostRange = "1m" | "3m" | "year" | "all";
export function rangeFrom(r: CostRange) {
  const now = today();
  if (r === "1m") return `${now.slice(0, 7)}-01`;
  if (r === "3m") return addDays(now, -90);
  if (r === "year") return `${now.slice(0, 4)}-01-01`;
  return "2000-01-01";
}

// ---------- item 65: cost by place ----------

export async function getCostByPlace(range: CostRange) {
  const from = rangeFrom(range);
  const [charges, prices, book, entered] = await Promise.all([getCharges(), getPrices(), getCostBook(), getHomeEnergy()]);
  const inRange = charges.filter((c) => c.day >= from);
  type Row = { key: string; label: string; sessions: number; kwh: number; cost: number };
  const rows: Record<string, Row> = {
    home: { key: "home", label: "Home (landlord)", sessions: 0, kwh: 0, cost: 0 },
    fast: { key: "fast", label: "Fast chargers", sessions: 0, kwh: 0, cost: 0 },
    other: { key: "other", label: "Other places", sessions: 0, kwh: 0, cost: 0 },
    free: { key: "free", label: "Free", sessions: 0, kwh: 0, cost: 0 },
  };
  for (const c of inRange) {
    const { cost } = chargeCost(c, prices, book);
    const k = c.atHome ? "home" : cost <= 0 ? "free" : c.kind === "DC fast" ? "fast" : "other";
    rows[k].sessions += 1;
    rows[k].kwh += c.used;
    rows[k].cost += cost;
  }
  // Home kWh typed in from the Tesla app are part of the landlord bill, so they are here too.
  for (const e of entered.filter((x) => x.end >= from)) {
    rows.home.kwh += e.kwh;
    rows.home.cost += e.kwh * (prices.on("landlord", e.end) ?? 0);
  }
  const list = Object.values(rows).filter((r) => r.sessions > 0 || r.kwh > 0);
  return { from, rows: list.map((r) => ({ ...r, perKwh: r.kwh > 0 ? r.cost / r.kwh : null })), totalCost: list.reduce((s, r) => s + r.cost, 0), totalKwh: list.reduce((s, r) => s + r.kwh, 0) };
}

// ---------- items 66 and 73: one session ----------

export type SessionDetail = {
  id: number;
  start: Date;
  end: Date | null;
  place: string | null;
  atHome: boolean;
  startPct: number;
  endPct: number;
  added: number | null;
  used: number | null;
  efficiency: number | null;
  minutes: number;
  cost: number;
  costSource: string;
  points: { t: number; kw: number | null; pct: number | null }[];
  maxKw: number | null;
};

export async function getSessionDetail(id: number): Promise<SessionDetail | null> {
  const [charges, prices, book] = await Promise.all([getCharges(), getPrices(), getCostBook()]);
  const c = charges.find((x) => x.id === id);
  if (!c) return null;
  const [row] = await read<{ end_date: Date | null; added: number | null; used: number | null }>(
    "select end_date, charge_energy_added::float as added, charge_energy_used::float as used from charging_processes where id = $1 and car_id = $2",
    [id, carId],
  );
  const pts = await read<{ date: Date; kw: number | null; pct: number | null }>("select date, charger_power::float as kw, battery_level as pct from charges where charging_process_id = $1 order by date", [id]);
  const t0 = pts[0]?.date.getTime() ?? c.start.getTime();
  const step = Math.max(1, Math.ceil(pts.length / 400));
  const cc = chargeCost(c, prices, book);
  return {
    id,
    start: c.start,
    end: row?.end_date ?? null,
    place: c.place,
    atHome: c.atHome,
    startPct: c.startPct,
    endPct: c.endPct,
    added: row?.added ?? null,
    used: row?.used ?? null,
    // Hidden when either number is missing or zero.
    efficiency: row?.added != null && row?.used != null && row.used > 0 && row.added > 0 ? row.added / row.used : null,
    minutes: c.minutes,
    cost: cc.cost,
    costSource: cc.source,
    points: pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => ({ t: (p.date.getTime() - t0) / 60_000, kw: p.kw, pct: p.pct })),
    maxKw: c.maxKw,
  };
}

/** Item 73: added divided by used, by place. Sessions missing either value are left out. */
export async function getEfficiencyByPlace(limit: number | null = 12) {
  const rows = await read<{ place: string | null; added: number; used: number; n: number }>(
    `select coalesce(g.name, a.name, nullif(concat_ws(' ', a.house_number, a.road), ''), 'Unknown place') as place,
            sum(cp.charge_energy_added)::float as added, sum(cp.charge_energy_used)::float as used, count(*)::int as n
       from charging_processes cp
       left join addresses a on a.id = cp.address_id
       left join geofences g on g.id = cp.geofence_id
      where cp.car_id = $1 and cp.end_date is not null and cp.charge_energy_added > 0 and cp.charge_energy_used > 0
      group by 1 order by sum(cp.charge_energy_used) desc, 1 limit $2`,
    [carId, limit],
  );
  return rows.map((r) => ({ ...r, efficiency: r.added / r.used }));
}

// ---------- item 67: charger map ----------

export async function getChargerSpots() {
  const [charges, prices, book] = await Promise.all([getCharges(), getPrices(), getCostBook()]);
  const ids = [...new Set(charges.map((c) => c.addressId).filter((x): x is number => x != null))];
  const addr = ids.length ? await read<{ id: number; lat: number; lon: number }>("select id, latitude::float as lat, longitude::float as lon from addresses where id = any($1::int[])", [ids]) : [];
  const at = new Map(addr.map((a) => [a.id, a]));
  const by = new Map<number, { place: string; lat: number; lon: number; n: number; kwh: number; cost: number; kwSum: number; kwN: number }>();
  for (const c of charges) {
    const a = c.addressId != null ? at.get(c.addressId) : undefined;
    if (!a || c.addressId == null) continue;
    const s = by.get(c.addressId) ?? { place: c.place ?? "Unknown place", lat: a.lat, lon: a.lon, n: 0, kwh: 0, cost: 0, kwSum: 0, kwN: 0 };
    s.n += 1;
    s.kwh += c.used;
    s.cost += chargeCost(c, prices, book).cost;
    if (c.minutes > 0 && c.added > 0) {
      s.kwSum += c.added / (c.minutes / 60);
      s.kwN += 1;
    }
    by.set(c.addressId, s);
  }
  return [...by.values()].map((s) => ({ place: s.place, lat: s.lat, lon: s.lon, sessions: s.n, kwh: s.kwh, avgCostPerKwh: s.kwh > 0 ? s.cost / s.kwh : null, avgKw: s.kwN ? s.kwSum / s.kwN : null }));
}

// ---------- item 70: charge limit advice ----------

export async function getLimitAdvice() {
  const [charges, drives] = await Promise.all([getCharges(), getAllDrives()]);
  const starts = drives.map((d) => d.start.getTime()).sort((a, b) => a - b);
  const month = today().slice(0, 7);
  let count = 0;
  let longest = 0;
  for (const c of charges) {
    if (c.endPct < 90 || c.day.slice(0, 7) !== month) continue;
    const end = c.start.getTime() + c.minutes * 60_000;
    const next = starts.find((s) => s > end) ?? Date.now();
    const hours = (next - end) / 3_600_000;
    if (hours > 12) count++;
    longest = Math.max(longest, hours);
  }
  return { count, longest };
}

// ---------- item 71: phantom drain ----------

export async function getParkedStretches() {
  // Parked stretches of more than 3 hours between two drives with no charge in between.
  const rows = await read<{ id: number; from: Date; to: Date; eb: number | null; sb: number | null; er: number | null; sr: number | null; temp: number | null }>(
    `with d as (
       select id, end_date, end_position_id, end_rated_range_km,
              lead(start_date) over (order by start_date) as ns,
              lead(start_position_id) over (order by start_date) as nsp,
              lead(start_rated_range_km) over (order by start_date) as nsr
         from drives where car_id = $1 and end_date is not null)
     select d.id, d.end_date as "from", d.ns as "to", e.battery_level as eb, s.battery_level as sb, e.outside_temp::float as temp,
            d.end_rated_range_km::float as er, d.nsr::float as sr
       from d
       join positions e on e.id = d.end_position_id
       join positions s on s.id = d.nsp
      where d.ns is not null and d.ns - d.end_date > interval '3 hours' and d.ns - d.end_date < interval '10 days'
        and not exists (select 1 from charging_processes cp where cp.car_id = $1 and cp.start_date between d.end_date and d.ns)
      order by d.end_date`,
    [carId],
  );
  return rows
    .filter((r) => r.eb != null && r.sb != null && r.eb >= r.sb)
    .map((r) => {
      const hours = (r.to.getTime() - r.from.getTime()) / 3_600_000;
      const lostPct = (r.eb as number) - (r.sb as number);
      const lostKm = r.er != null && r.sr != null ? Math.max(0, r.er - r.sr) : null;
      return { driveId: r.id, temp: r.temp, from: r.from, hours, lostPct, lostKm, perDayPct: (lostPct / hours) * 24, perDayKm: lostKm != null ? (lostKm / hours) * 24 : null };
    });
}

export async function getPhantomDrain() {
  const nights = await getParkedStretches();
  const byMonth = new Map<string, { hours: number; pct: number; km: number }>();
  for (const n of nights) {
    const k = n.from.toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 7);
    const m = byMonth.get(k) ?? { hours: 0, pct: 0, km: 0 };
    m.hours += n.hours;
    m.pct += n.lostPct;
    m.km += n.lostKm ?? 0;
    byMonth.set(k, m);
  }
  return {
    stretches: nights,
    nights: nights.slice(-14).reverse(),
    months: [...byMonth].map(([month, m]) => ({ month, perDayPct: (m.pct / m.hours) * 24, perDayKm: (m.km / m.hours) * 24, hours: m.hours })).sort((a, b) => a.month.localeCompare(b.month)),
  };
}

// ---------- item 74: home charging streak ----------

export async function getHomeStreak() {
  const charges = await getCharges();
  const home = charges.filter((c): c is Charge => c.atHome);
  const nights = new Set<string>();
  for (const c of home) {
    const end = c.start.getTime() + c.minutes * 60_000;
    // A night counts when the car was plugged in at home at 3 a.m. (the process runs on Demo region time).
    for (let d = addDays(c.day, 0); d <= addDays(new Date(end).toLocaleDateString("en-CA", { timeZone: TZ }), 0); d = addDays(d, 1)) {
      const at = new Date(`${d}T03:00:00`).getTime();
      if (c.start.getTime() <= at && end >= at) nights.add(d);
    }
  }
  // Away days (Settings > Away mode) are skipped: they neither count nor break the streak. With none marked this is the same as before.
  return streaksWithAway(nights, await awayDays(), today());
}
