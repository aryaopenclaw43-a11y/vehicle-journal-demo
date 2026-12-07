import "server-only";

import { chargeKind } from "@/lib/car";

import { read } from "./db";
import { carId } from "./live";

export const TZ = "UTC";

/** Today in Demo region as YYYY-MM-DD. */
export function today(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}

// ---------- settings and prices ----------

export type Settings = Record<string, unknown>;

export async function getSettings(): Promise<Settings> {
  const rows = await read<{ key: string; value: unknown }>("select key, value from journal.settings");
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function sNum(s: Settings, key: string, fallback: number | null = null): number | null {
  const v = s[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

/** On/off setting. Missing means the default, so existing behaviour never changes until a switch is turned off. */
export function sBool(s: Settings, key: string, fallback = true): boolean {
  const v = s[key];
  return typeof v === "boolean" ? v : fallback;
}

export function sStr(s: Settings, key: string, fallback: string): string {
  const v = s[key];
  return typeof v === "string" ? v : fallback;
}

export type PriceKind = "gas" | "landlord" | "hydro" | "fast";
export type Prices = { on: (kind: PriceKind, day: string) => number | null; rowOn: (kind: PriceKind, day: string) => { from: string; note: string | null } | null; latest: Record<PriceKind, { price: number; from: string; note: string | null } | undefined> };

export async function getPrices(): Promise<Prices> {
  const rows = await read<{ kind: PriceKind; price: number; from: string; note: string | null }>(
    "select kind, price, effective_from::text as from, note from journal.price_history order by kind, effective_from",
  );
  const byKind = new Map<PriceKind, typeof rows>();
  for (const r of rows) byKind.set(r.kind, [...(byKind.get(r.kind) ?? []), r]);
  const latest = {} as Prices["latest"];
  for (const [k, list] of byKind) latest[k] = list[list.length - 1];
  return {
    latest,
    rowOn(kind, day) {
      const list = byKind.get(kind);
      if (!list?.length) return null;
      let hit = list[0];
      for (const r of list) if (r.from <= day) hit = r;
      return { from: hit.from, note: hit.note };
    },
    on(kind, day) {
      const list = byKind.get(kind);
      if (!list?.length) return null;
      let p: number | null = null;
      for (const r of list) if (r.from <= day) p = r.price;
      // Before the first price: use the first one rather than nothing.
      return p ?? list[0].price;
    },
  };
}

// ---------- kilometres per day ----------

/** offline = the part of unrecorded km from gaps of 2+ days (TeslaMate down), not small misses between drives. */
export type DayKm = { day: string; recorded: number; unrecorded: number; offline: number };

/**
 * Kilometres per day. "recorded" comes from TeslaMate drives. "unrecorded" is odometer distance
 * TeslaMate missed (offline, lost drives), spread evenly over the days it happened.
 * The two together add up to the odometer.
 */
export async function getDailyKm(): Promise<DayKm[]> {
  return read<DayKm>(
    `with d as (
       select start_date, end_date, start_km, end_km,
              lag(end_km)   over (order by start_date) as prev_km,
              lag(end_date) over (order by start_date) as prev_end
         from drives where car_id = $1 and end_km is not null and start_km is not null
     ),
     rec as (
       select (start_date at time zone 'utc' at time zone $2)::date as day,
              sum(greatest(end_km - start_km, 0)) as km
         from d group by 1
     ),
     gaps as (
       select (prev_end at time zone 'utc' at time zone $2)::date as d0,
              (start_date at time zone 'utc' at time zone $2)::date as d1,
              start_km - prev_km as km
         from d where start_km - prev_km > 0.5
     ),
     gap_days as (
       select g.day::date as day, gaps.km / (gaps.d1 - gaps.d0 + 1) as km,
              (gaps.d1 - gaps.d0) >= 2 as long_gap
         from gaps, generate_series(gaps.d0, gaps.d1, interval '1 day') as g(day)
     )
     select day::text as day,
            coalesce(sum(r_km), 0)::float as recorded,
            coalesce(sum(g_km), 0)::float as unrecorded,
            coalesce(sum(g_km) filter (where long_gap), 0)::float as offline
       from (select day, km as r_km, null::float as g_km, false as long_gap from rec
             union all select day, null, km, long_gap from gap_days) x
      group by day order by day`,
    [carId, TZ],
  );
}

// ---------- charges ----------

export type Charge = {
  id: number;
  day: string;
  start: Date;
  minutes: number;
  used: number;
  added: number;
  startPct: number;
  endPct: number;
  maxV: number | null;
  maxKw: number | null;
  atHome: boolean;
  addressId: number | null;
  place: string | null;
  outsideTemp: number | null;
  kind: "120 V" | "240 V" | "DC fast" | "other";
};

export async function getCharges(): Promise<Charge[]> {
  const rows = await read<Omit<Charge, "kind">>(
    `with home as (
       select coalesce(
         (select nullif(value::text, 'null')::int from journal.settings where key = 'home_address_id'),
         (select cp.address_id
            from charging_processes cp
            left join lateral (select max(charger_power) kw from charges where charging_process_id = cp.id) c on true
           where cp.car_id = $1 and cp.address_id is not null and coalesce(c.kw, 0) <= 25
           group by 1 order by count(*) desc limit 1)
       ) as address_id,
       (select id from geofences where lower(name) = 'home' limit 1) as geofence_id
     )
     select cp.id,
            (cp.start_date at time zone 'utc' at time zone $2)::date::text as day,
            cp.start_date as start,
            coalesce(cp.duration_min, 0) as minutes,
            cp.address_id as "addressId",
            coalesce(g.name, a.name, nullif(concat_ws(', ', nullif(concat_ws(' ', a.house_number, a.road), ''), a.city), '')) as place,
            cp.outside_temp_avg::float as "outsideTemp",
            coalesce(cp.charge_energy_used, cp.charge_energy_added, 0)::float as used,
            coalesce(cp.charge_energy_added, 0)::float as added,
            cp.start_battery_level as "startPct", cp.end_battery_level as "endPct",
            c.max_v::float as "maxV", c.max_kw::float as "maxKw",
            coalesce(cp.address_id = home.address_id or cp.geofence_id = home.geofence_id, false) as "atHome"
       from charging_processes cp cross join home
       left join addresses a on a.id = cp.address_id
       left join geofences g on g.id = cp.geofence_id
       left join lateral (select max(charger_voltage) max_v, max(charger_power) max_kw
                            from charges where charging_process_id = cp.id) c on true
      where cp.car_id = $1 and cp.end_date is not null
      order by cp.start_date`,
    [carId, TZ],
  );
  return rows.map((r) => ({ ...r, kind: chargeKind(r.maxV, r.maxKw) ?? "other" }));
}

export type CostBook = { overrides: Map<number, number>; placeRates: Map<number, number> };

export async function getCostBook(): Promise<CostBook> {
  const [o, p] = await Promise.all([
    read<{ id: number; cost: number }>("select charging_process_id as id, cost from journal.charge_costs"),
    read<{ id: number; rate: number }>("select address_id as id, price_per_kwh as rate from journal.place_prices"),
  ]);
  return { overrides: new Map(o.map((r) => [r.id, r.cost])), placeRates: new Map(p.map((r) => [r.id, r.rate])) };
}

/** Home kWh entered by hand for days TeslaMate missed (e.g. Tesla app charge stats). */
export type HomeEnergy = { id: number; start: string; end: string; kwh: number; source: string; note: string | null };

export async function getHomeEnergy(): Promise<HomeEnergy[]> {
  return read<HomeEnergy>(
    `select id, period_start::text as start, period_end::text as end, kwh::float as kwh, source, note
       from journal.home_energy order by period_start, id`,
  );
}

export type CostSource ="entered" | "place rate" | "default fast rate" | "landlord rate";

/**
 * What a charge cost, and where the number came from.
 * Home: landlord price. Away: amount you entered > that place's rate > the default fast-charger rate.
 */
export function chargeCost(c: Charge, prices: Prices, book?: CostBook): { cost: number; source: CostSource } {
  if (c.atHome) return { cost: c.used * (prices.on("landlord", c.day) ?? 0), source: "landlord rate" };
  const entered = book?.overrides.get(c.id);
  if (entered != null) return { cost: entered, source: "entered" };
  const place = c.addressId != null ? book?.placeRates.get(c.addressId) : undefined;
  if (place != null) return { cost: c.used * place, source: "place rate" };
  return { cost: c.used * (prices.on("fast", c.day) ?? 0), source: "default fast rate" };
}

// ---------- journal inputs ----------

export async function getEarnings() {
  return read<{ id: number; start: string; end: string; amount: number; tips: number; note: string | null }>(
    `select id, period_start::text as start, period_end::text as end, amount, tips::float as tips, note
       from journal.uber_earnings order by period_start`,
  );
}

export async function getExpenses() {
  return read<{ id: number; day: string; category: string; amount: number; note: string | null }>(
    "select id, spent_on::text as day, category, amount, note from journal.expenses order by spent_on",
  );
}

/** Recorded km of drives tagged as Uber, per day. */
export async function getUberKmByDay() {
  return read<{ day: string; km: number; minutes: number }>(
    `select (d.start_date at time zone 'utc' at time zone $2)::date::text as day,
            sum(greatest(d.end_km - d.start_km, 0))::float as km,
            coalesce(sum(d.duration_min), 0)::float as minutes
       from drives d join journal.drive_tags t on t.drive_id = d.id and t.tag = 'uber'
      where d.car_id = $1 group by 1 order by 1`,
    [carId, TZ],
  );
}
