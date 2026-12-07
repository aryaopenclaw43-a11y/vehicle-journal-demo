import "server-only";

import { getAllDrives } from "./drive-data";
import type { DriveItem } from "./drives";
import { TZ, today } from "./journal-data";

export type RingDay = { day: string; km: number; kind: "uber" | "family" | "other" | "none" | "nodata"; drives: number; /** Marked away in Settings > Away mode. */ away?: boolean };

/**
 * G2 (7): one entry per day of the year for the ring on Drives and Home. The kind is the tag that carries most of that day's
 * km. A day with no drive is "none"; a day before the first recorded drive, or after today, is "nodata".
 */
export async function getYearRing(year: number, recorded?: DriveItem[]): Promise<RingDay[]> {
  const drives = recorded ?? await getAllDrives();
  const now = today();
  const first = drives.length ? drives.map((d) => d.start.toLocaleDateString("en-CA", { timeZone: TZ })).sort()[0] : now;
  const by = new Map<string, { km: number; uber: number; family: number; n: number }>();
  for (const d of drives) {
    const day = d.start.toLocaleDateString("en-CA", { timeZone: TZ });
    if (!day.startsWith(String(year))) continue;
    const e = by.get(day) ?? { km: 0, uber: 0, family: 0, n: 0 };
    e.km += d.km;
    e.n += 1;
    if (d.tag === "uber") e.uber += d.km;
    if (d.tag === "family") e.family += d.km;
    by.set(day, e);
  }
  const out: RingDay[] = [];
  const dim = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1 ? 366 : 365;
  for (let i = 0; i < dim; i++) {
    const day = new Date(Date.UTC(year, 0, 1 + i)).toISOString().slice(0, 10);
    const e = by.get(day);
    if (day > now || day < first) out.push({ day, km: 0, kind: "nodata", drives: 0 });
    else if (!e) out.push({ day, km: 0, kind: "none", drives: 0 });
    else out.push({ day, km: e.km, drives: e.n, kind: e.uber >= e.family && e.uber > e.km / 2 ? "uber" : e.family > e.km / 2 ? "family" : "other" });
  }
  return out;
}
