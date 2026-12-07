import "server-only";

import { WEEKS_PER_MONTH } from "@/lib/whatif";
import { localDay } from "./drive-data";
import { getDailyKm } from "./journal-data";
import type { MoneyPage } from "./money";
import { getEarningRows, getShifts, type EarningRow, type Shift } from "./uber";

// A shift day is only a price sample when it has an itemized daily earnings entry.
export function sampleEvenings(shifts: Shift[], earnings: EarningRow[], at = Date.now()) {
  const cutoff = at - 56 * 86_400_000;
  const days = new Set(shifts.filter((shift) => shift.endedAt && shift.startedAt.getTime() >= cutoff).map((shift) => localDay(shift.startedAt)));
  const amounts = new Map<string, number>();
  for (const row of earnings) if (row.start === row.end && days.has(row.start)) {
    amounts.set(row.start, (amounts.get(row.start) ?? 0) + row.amount);
  }
  const values = [...amounts.values()].sort((a, b) => a - b);
  const count = values.length;
  const mid = Math.floor(count / 2);
  const median = count < 4 ? null : count % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  return { median, count };
}

export async function recentEvenings() {
  const [shifts, earnings] = await Promise.all([getShifts(120), getEarningRows()]);
  return sampleEvenings(shifts, earnings);
}

/** Reference-car litres at the same 90-day mileage pace as the existing planner. */
export async function referenceLitres(p: MoneyPage["home"]) {
  const end = Date.parse(`${p.asOf}T12:00:00Z`);
  const recent = new Date(end - 89 * 86_400_000).toISOString().slice(0, 10);
  const from = p.goal.start > recent ? p.goal.start : recent;
  const days = (end - Date.parse(`${from}T12:00:00Z`)) / 86_400_000 + 1;
  if (days <= 0 || p.inputs.gas == null) return null;
  const km = (await getDailyKm()).filter((day) => day.day >= from && day.day <= p.asOf).reduce((sum, day) => sum + day.recorded + day.unrecorded, 0);
  return km > 0 ? km / days * (WEEKS_PER_MONTH * 7) * p.basis.l100 / 100 : null;
}
