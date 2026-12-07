import "server-only";

import { offsetDay } from "@/lib/timeline";

import { localDay } from "./drive-data";
import type { DriveItem } from "./drives";
import { getCharges, today } from "./journal-data";

export async function getYearLandscape(drives: DriveItem[], selectedYear?: string) {
  const daily = new Map<string, { km: number; tempSum: number; tempMinutes: number; uber: boolean; kwh: number | null }>();
  function day(key: string) {
    const row = daily.get(key) ?? { km: 0, tempSum: 0, tempMinutes: 0, uber: false, kwh: null };
    daily.set(key, row);
    return row;
  }
  for (const drive of drives) {
    const row = day(localDay(drive.start));
    row.km += drive.km;
    row.uber ||= drive.tag === "uber";
    if (drive.temp !== null && drive.minutes > 0) {
      row.tempSum += drive.temp * drive.minutes;
      row.tempMinutes += drive.minutes;
    }
  }
  for (const charge of await getCharges().catch(() => [])) {
    const row = day(charge.day);
    row.kwh = (row.kwh ?? 0) + charge.added;
  }
  const years = [...new Set([...daily.keys()].map((key) => key.slice(0, 4)))].sort().reverse();
  const year = selectedYear && years.includes(selectedYear) ? selectedYear : years[0] ?? "";
  const days = [];
  for (let key = `${year}-01-01`; year && key.startsWith(year); key = offsetDay(key, 1)) {
    const row = daily.get(key);
    days.push({
      day: key,
      km: row?.km ?? 0,
      temp: row && row.tempMinutes > 0 ? row.tempSum / row.tempMinutes : null,
      uber: row?.uber ?? false,
      kwh: row?.kwh ?? null,
    });
  }
  return { years, year, days, currentDay: today() };
}
