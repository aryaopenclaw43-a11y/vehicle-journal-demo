import "server-only";

import { getToday } from "./home";
import { read } from "./db";
import { getSettings, sNum, today, TZ } from "./journal-data";
import { carId } from "./live";
import { washState } from "./care";
import { documentsDue } from "./ownership";
import { getEarningRows, weeklyEarnings } from "./uber";
import { getAllDrives, localDay } from "./drive-data";
import { shownMilestones } from "./milestones";
import { getTires, listDocuments } from "./ownership";

/**
 * The one shared snapshot every Home view reads (work order 7, B1): the numbers the Board already shows, gathered once, with
 * the saved values to fall back on when the car is asleep. A view never calculates its own version of a figure.
 */
export async function getCarSnapshot() {
  const [pos, settings, todayN, wash, docs, entries, drives, medals, allDocs, tires] = await Promise.all([
    read<{ date: Date; battery_level: number | null; rated_battery_range_km: number | null; odometer: number | null; outside_temp: number | null; inside_temp: number | null; tpms_pressure_fl: number | null; tpms_pressure_fr: number | null; tpms_pressure_rl: number | null; tpms_pressure_rr: number | null }>(
      "select date, battery_level, rated_battery_range_km, odometer, outside_temp, inside_temp, tpms_pressure_fl::float as tpms_pressure_fl, tpms_pressure_fr::float as tpms_pressure_fr, tpms_pressure_rl::float as tpms_pressure_rl, tpms_pressure_rr::float as tpms_pressure_rr from positions where car_id = $1 order by date desc limit 1",
      [carId],
    ),
    getSettings(),
    getToday().catch(() => null),
    washState().catch(() => null),
    documentsDue().catch(() => []),
    getEarningRows().catch(() => []),
    getAllDrives().catch(() => []),
    shownMilestones().catch(() => []),
    listDocuments().catch(() => []),
    getTires().catch(() => []),
  ]);
  const p = pos[0];
  const now = today();
  const month = (n: number) => {
    const d = new Date(`${now}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - n);
    return d.toISOString().slice(0, 10);
  };
  const back = month(1);
  const lookBack = drives.filter((d) => localDay(d.start) === back);
  const nextDoc = docs.sort((a, b) => (a.left ?? 999) - (b.left ?? 999))[0] ?? null;
  const goal = sNum(settings, "uber_weekly_goal");
  return {
    saved: { battery: p?.battery_level ?? null, range: p?.rated_battery_range_km ?? null, odometer: p?.odometer ?? null, outside: p?.outside_temp ?? null, inside: p?.inside_temp ?? null, tires: { fl: p?.tpms_pressure_fl ?? null, fr: p?.tpms_pressure_fr ?? null, rl: p?.tpms_pressure_rl ?? null, rr: p?.tpms_pressure_rr ?? null }, at: p?.date.toISOString() ?? null, atLabel: p?.date.toLocaleString("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }) ?? null },
    today: todayN ? { km: todayN.km, earned: todayN.earned, kwh: todayN.kwh } : null,
    week: { earned: weeklyEarnings(entries), goal },
    lastEarning: entries.length ? entries[entries.length - 1] : null,
    wash: wash ? { last: wash.last, daysSince: wash.daysSince } : null,
    medals: medals.length,
    docCount: allDocs.length,
    tireOn: tires.find((t) => t.mounted)?.name ?? null,
    doc: nextDoc ? { title: nextDoc.title, left: nextDoc.left } : null,
    lookBack: { day: back, drives: lookBack.length, km: lookBack.reduce((s, d) => s + d.km, 0) },
    nowLocalHour: Number(new Date().toLocaleString("en-CA", { hour: "numeric", hour12: false, timeZone: TZ })) % 24,
  };
}
export type CarSnapshot = Awaited<ReturnType<typeof getCarSnapshot>>;
