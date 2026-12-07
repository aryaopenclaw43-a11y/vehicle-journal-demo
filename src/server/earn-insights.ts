import "server-only";

import { type ShiftIn, dayOfMs } from "@/lib/earn";

import { getAllDrives } from "./drive-data";
import { read } from "./db";
import { getSettings, sNum, TZ } from "./journal-data";
import { getHomeMoney } from "./money";
import { getEarningRows, getShifts, share } from "./uber";

export const WEAR_DEFAULT_CENTS = 6;

/** Completed shifts with their km, the earnings entered for each shift day, and the existing electricity cost per km. */
export async function loadEarn(period?: { from: string; to: string }) {
  const [shifts, entries, drives, settings, money] = await Promise.all([getShifts(1000), getEarningRows(), getAllDrives().catch(() => []), getSettings(), getHomeMoney().catch(() => null)]);
  const done = shifts.filter((s) => s.endedAt);
  const ins: ShiftIn[] = done
    .map((s) => {
      const end = (s.endedAt as Date).getTime();
      const start = s.startedAt.getTime();
      return { id: s.id, start, end, km: drives.filter((d) => d.start.getTime() >= start && d.start.getTime() <= end).reduce((a, d) => a + d.km, 0), paidKm: s.paidKm };
    })
    .filter((s) => !period || (dayOfMs(s.start, TZ) >= period.from && dayOfMs(s.start, TZ) <= period.to));
  const days = [...new Set(ins.map((s) => dayOfMs(s.start, TZ)))];
  const dayEarnings = new Map<string, number>();
  for (const d of days) {
    const e = entries.reduce((sum, row) => sum + share(row, d, d, "amount") + share(row, d, d, "tips"), 0);
    if (e > 0) dayEarnings.set(d, e);
  }
  return {
    shifts: ins,
    dayEarnings,
    elecPerKm: money?.basis.elecPerKm ?? 0,
    wearPerKm: (sNum(settings, "wear_cents_per_km", WEAR_DEFAULT_CENTS) ?? WEAR_DEFAULT_CENTS) / 100,
    since: ins.length ? dayOfMs(Math.min(...ins.map((s) => s.start)), TZ) : null,
  };
}

/** Average temperature of each given day (Demo region), from the stored hourly weather. Days without stored hours are absent. */
export async function dayTemps(days: string[]): Promise<Map<string, number>> {
  if (!days.length) return new Map();
  const rows = await read<{ day: string; t: number }>(
    `select (at at time zone 'utc' at time zone $2)::date::text as day, avg(temp_c)::float as t
       from journal.weather_hourly where (at at time zone 'utc' at time zone $2)::date = any($1::date[]) group by 1`,
    [days, TZ],
  );
  return new Map(rows.map((r) => [r.day, r.t]));
}
