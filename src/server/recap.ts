import "server-only";

import { read } from "./db";
import { getAllDrives } from "./drive-data";
import { getCharges, TZ } from "./journal-data";
import { carId } from "./live";
import { getMonthReport } from "./money-extra";

export type MonthRecap = {
  month: string;
  label: string;
  km: number;
  drives: number;
  best: { day: string; whKm: number } | null;
  worst: { day: string; whKm: number } | null;
  homeNights: number;
  uber: number;
  gasSaved: number;
  coldest: { temp: number; day: string; driveId: number } | null;
  longest: { km: number; day: string; driveId: number } | null;
};

const dayOf = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

export type RecapPhoto = { driveId: number; filename: string; day: string };

export async function getRecapPhotos(month: string) {
  return read<RecapPhoto>(`
    select "driveId", filename, taken::date::text as day from (
      select distinct on (d.id) d.id as "driveId", p.filename,
        coalesce(p.captured_at, d.start_date at time zone 'UTC') at time zone $2 as taken
      from journal.drive_photos p join drives d on d.id = p.drive_id
      where d.car_id = $1 and p.mime in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
        and (coalesce(p.captured_at, d.start_date at time zone 'UTC') at time zone $2) >= $3::date
        and (coalesce(p.captured_at, d.start_date at time zone 'UTC') at time zone $2) < $3::date + interval '1 month'
      order by d.id, p.captured_at nulls last, p.id
    ) photos order by taken, "driveId" limit 3`, [carId, TZ, `${month}-01`]);
}

/**
 * G2 (5): the month in a few figures. Everything comes from what the app already works out: the drives list (km, energy, outside
 * temperature), the charges (home or not) and the monthly report (Uber earned, gas saved). Days under 5 km are left out of the
 * best and worst efficiency day so a trip to the shop cannot win.
 */
export async function getMonthRecap(month: string): Promise<MonthRecap> {
  const [drives, charges, report] = await Promise.all([getAllDrives(), getCharges().catch(() => []), getMonthReport(month)]);
  const mine = drives.filter((d) => dayOf(d.start).startsWith(month));
  const byDay = new Map<string, { km: number; wh: number }>();
  for (const d of mine) {
    if (d.whKm == null) continue;
    const day = dayOf(d.start);
    const e = byDay.get(day) ?? { km: 0, wh: 0 };
    e.km += d.km;
    e.wh += d.whKm * d.km;
    byDay.set(day, e);
  }
  const days = [...byDay].filter(([, e]) => e.km >= 5).map(([day, e]) => ({ day, whKm: e.wh / e.km }));
  days.sort((a, b) => a.whKm - b.whKm);
  const temps = mine.filter((d) => d.temp != null).sort((a, b) => (a.temp as number) - (b.temp as number));
  const longest = [...mine].sort((a, b) => b.km - a.km)[0];
  const nights = new Set(charges.filter((c) => c.atHome && c.day.startsWith(month)).map((c) => c.day));
  return {
    month,
    label: new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", timeZone: "UTC" }),
    km: mine.reduce((s, d) => s + d.km, 0),
    drives: mine.length,
    best: days[0] ?? null,
    worst: days.length > 1 ? days[days.length - 1] : null,
    homeNights: nights.size,
    uber: report.earned,
    gasSaved: report.gasSaved,
    coldest: temps[0] ? { temp: temps[0].temp as number, day: dayOf(temps[0].start), driveId: temps[0].id } : null,
    longest: longest ? { km: longest.km, day: dayOf(longest.start), driveId: longest.id } : null,
  };
}
