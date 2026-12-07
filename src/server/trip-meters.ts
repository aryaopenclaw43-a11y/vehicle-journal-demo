import "server-only";

import { earningsSince, type TripMeter, parseMeters } from "@/lib/trip-meters";

import { read } from "./db";
import { getSettings, today, TZ } from "./journal-data";
import { carId } from "./live";
import { getMoneyPeriods } from "./money";
import { getEarningRows } from "./uber";

export type MeterReading = TripMeter & { startLabel: string; km: number; kwh: number; cost: number | null; earned: number | null };

const startDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const startLabel = (iso: string) => new Date(iso).toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });

export async function getMeters(): Promise<TripMeter[]> {
  return parseMeters((await getSettings()).trip_meters);
}

/** Each meter's totals since its start. km and kWh from the exact start moment; cost and earnings by whole days from the start day. */
export async function readMeters(): Promise<MeterReading[]> {
  const meters = await getMeters();
  if (!meters.length) return [];
  const now = today();
  const [periods, earnings, totals] = await Promise.all([
    getMoneyPeriods(meters.map((m) => ({ from: startDay(m.start), to: now }))).catch(() => null),
    getEarningRows().catch(() => null),
    Promise.all(meters.map(async (m) => {
      const [drive] = await read<{ km: number }>(
        "select coalesce(sum(distance), 0)::float as km from drives where car_id = $1 and end_date is not null and start_date >= ($2::timestamptz at time zone 'UTC')", [carId, m.start],
      );
      const [charge] = await read<{ kwh: number }>(
        "select coalesce(sum(coalesce(charge_energy_used, charge_energy_added, 0)), 0)::float as kwh from charging_processes where car_id = $1 and start_date >= ($2::timestamptz at time zone 'UTC')", [carId, m.start],
      );
      return { km: drive?.km ?? 0, kwh: charge?.kwh ?? 0 };
    })),
  ]);
  return meters.map((m, i) => ({
    ...m, startLabel: startLabel(m.start), km: totals[i].km, kwh: totals[i].kwh,
    cost: periods?.[i]?.electricity ?? null,
    earned: earnings ? earningsSince(earnings, startDay(m.start), now) : null,
  }));
}
