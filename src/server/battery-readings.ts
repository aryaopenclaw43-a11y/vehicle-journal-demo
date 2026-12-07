import "server-only";

import { read } from "./db";
import { TZ } from "./journal-data";

export type BatteryReading = { day: string; km: number; maxRange: number | null; kwh: number | null };

/** Capacity readings imported from the owner's export, oldest first. Empty if the table is not there yet. */
export async function getBatteryReadings(): Promise<BatteryReading[]> {
  const rows = await read<{ day: string; km: number; max: number | null; kwh: number | null }>(
    `select to_char(at at time zone $1, 'YYYY-MM-DD') as day, odometer_km::float as km, max_range_km::float as max, usable_kwh::float as kwh
       from journal.battery_readings order by at`,
    [TZ],
  ).catch(() => []);
  return rows.map((r) => ({ day: r.day, km: r.km, maxRange: r.max, kwh: r.kwh }));
}
