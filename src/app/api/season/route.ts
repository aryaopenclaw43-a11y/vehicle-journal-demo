import { cookies } from "next/headers";

import { getAllDrives, localDay } from "@/server/drive-data";
import { today } from "@/server/journal-data";

/**
 * Season arrival (work order 8, item 148): the first recorded day of a season on which the day's average drive temperature crossed that season's mark.
 * Meteorological seasons. Marks: autumn at or below 10 °C, winter at or below 0 °C, spring at or above 10 °C, summer at or above 20 °C.
 * Only days with a recorded drive count, so "first recorded day" is the honest wording. Returns the newest such day within the last 7 days, or null.
 */
const SEASONS = [
  { id: "winter", months: [11, 0, 1], word: "Winter", mark: "at or below 0 °C", hit: (t: number) => t <= 0 },
  { id: "spring", months: [2, 3, 4], word: "Spring", mark: "at or above 10 °C", hit: (t: number) => t >= 10 },
  { id: "summer", months: [5, 6, 7], word: "Summer", mark: "at or above 20 °C", hit: (t: number) => t >= 20 },
  { id: "autumn", months: [8, 9, 10], word: "Autumn", mark: "at or below 10 °C", hit: (t: number) => t <= 10 },
] as const;

const dayMs = (d: string) => Date.parse(`${d}T12:00:00Z`);

export async function GET() {
  const options = { headers: { "Cache-Control": "private, no-store" } };
  if ((await cookies()).get("demo")?.value === "1") return Response.json(null, options);
  try {
    const now = today();
    const drives = await getAllDrives();
    const byDay = Map.groupBy(
      drives.filter((d) => d.temp != null),
      (d) => localDay(d.start),
    );
    const days = [...byDay.entries()]
      .map(([day, rows]) => ({
        day,
        temp: rows.reduce((s, r) => s + (r.temp ?? 0), 0) / rows.length,
        km: rows.reduce((s, r) => s + r.km, 0),
        drives: rows.length,
      }))
      .sort((a, b) => a.day.localeCompare(b.day));
    let found: { id: string; season: string; mark: string; day: string; temp: number; km: number; drives: number } | null = null;
    for (const season of SEASONS) {
      const mine = days.filter((d) => (season.months as readonly number[]).includes(new Date(`${d.day}T12:00:00Z`).getUTCMonth()));
      // The season's year: a December day belongs to the winter that starts that year, January and February to the one that began the year before.
      const groups = Map.groupBy(mine, (d) => {
        const dt = new Date(`${d.day}T12:00:00Z`);
        return season.id === "winter" && dt.getUTCMonth() < 2 ? dt.getUTCFullYear() - 1 : dt.getUTCFullYear();
      });
      for (const [year, rows] of groups) {
        const first = rows.find((d) => season.hit(d.temp));
        if (!first) continue;
        const age = (dayMs(now) - dayMs(first.day)) / 86_400_000;
        if (age < 0 || age > 7) continue;
        if (!found || first.day > found.day) {
          found = { id: `${season.id}-${year}`, season: season.word, mark: season.mark, day: first.day, temp: Math.round(first.temp * 10) / 10, km: Math.round(first.km * 10) / 10, drives: first.drives };
        }
      }
    }
    return Response.json(found, options);
  } catch {
    return Response.json(null, { ...options, status: 503 });
  }
}
