import "server-only";

import { latestRun } from "@/lib/break-reminder";
import { simulate } from "@/lib/planner";
import { compareScenario, startingScenario, WEEKS_PER_MONTH } from "@/lib/whatif";

import { read } from "./db";
import { getAllDrives, localDay } from "./drive-data";
import { getSettings, sNum, TZ, today } from "./journal-data";
import { carId } from "./live";
import { getHomeMoney, getMoneyPage } from "./money";
import { sampleEvenings } from "./playground";
import { getEarningRows, getShifts, weeklyEarnings } from "./uber";

const stamp = (d: Date) =>
  d.toLocaleString("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });

/** Entries typed for exactly one day. Entries that cover a range are not assigned to a shift. */
function dayEntries(entries: Awaited<ReturnType<typeof getEarningRows>>, day: string) {
  const single = entries.filter((e) => e.start === day && e.end === day);
  const ranged = entries.filter((e) => e.start !== e.end && e.start <= day && e.end >= day);
  return { entered: single.reduce((s, e) => s + e.amount + e.tips, 0), count: single.length, ranged: ranged.length };
}

/** What the shift screen needs on the server: the persisted shift, the week, the saved battery and odometer. */
export async function getShiftScreen() {
  const [shifts, entries, settings, home] = await Promise.all([
    getShifts(120),
    getEarningRows(),
    getSettings(),
    getHomeMoney().catch(() => null),
  ]);
  const open = shifts.find((s) => !s.endedAt) ?? null;
  const now = today();
  const goal = sNum(settings, "uber_weekly_goal");
  const tonight = dayEntries(entries, now);

  const [last] = await read<{
    date: Date;
    battery_level: number | null;
    odometer: number | null;
    lat: number | null;
    lon: number | null;
  }>(
    "select date, battery_level, odometer::float as odometer, latitude::float as lat, longitude::float as lon from positions where car_id = $1 order by date desc limit 1",
    [carId],
  );
  let atStart: { battery: number | null; odometer: number | null } | null = null;
  let chargedDuring = false;
  if (open) {
    const [s] = await read<{ battery_level: number | null; odometer: number | null }>(
      "select battery_level, odometer::float as odometer from positions where car_id = $1 and date >= $2 order by date asc limit 1",
      [carId, open.startedAt],
    );
    atStart = s ? { battery: s.battery_level, odometer: s.odometer } : null;
    const [c] = await read<{ n: number }>(
      "select count(*)::int as n from charging_processes where car_id = $1 and (end_date is null or end_date >= $2)",
      [carId, open.startedAt],
    );
    chargedDuring = (c?.n ?? 0) > 0;
  }

  // The latest stretch of continuous driving: drives with gaps under ten minutes between them (for the break reminder).
  const sinceMs = Date.now() - 12 * 3_600_000;
  const recent = (await getAllDrives().catch(() => []))
    .filter((d) => d.end.getTime() >= sinceMs)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const run = latestRun(recent.map((d) => ({ start: d.start.getTime(), end: d.end.getTime(), minutes: d.minutes })));
  const breakOn = settings.break_reminder !== false;
  const breakAfter = sNum(settings, "break_minutes", 120) ?? 120;

  return {
    run,
    breakOn,
    breakAfter,
    open: open && {
      id: open.id,
      startedAt: open.startedAt.toISOString(),
      startedLabel: stamp(open.startedAt),
      paidKm: open.paidKm,
    },
    day: now,
    goal,
    weekEarned: weeklyEarnings(entries),
    tonight,
    usual: sampleEvenings(shifts, entries).median,
    nowMs: Date.now(),
    saved: {
      lat: last?.lat ?? null,
      lon: last?.lon ?? null,
      battery: last?.battery_level ?? null,
      odometer: last?.odometer ?? null,
      at: last ? last.date.toISOString() : null,
      atLabel: last ? stamp(last.date) : null,
    },
    atStart,
    chargedDuring,
    elecPerKm: home?.basis.elecPerKm ?? null,
  };
}
export type ShiftScreen = Awaited<ReturnType<typeof getShiftScreen>>;

/** The saved positions since the open shift began, thinned to about 500, as [longitude, latitude]. */
export async function getShiftTrail(): Promise<[number, number][]> {
  const [open] = await read<{ started_at: Date }>(
    "select started_at from journal.shifts where ended_at is null limit 1",
  );
  if (!open) return [];
  const pts = await read<{ lat: number; lon: number }>(
    "select latitude::float as lat, longitude::float as lon from positions where car_id = $1 and date >= $2 order by date",
    [carId, open.started_at],
  );
  const step = Math.max(1, Math.ceil(pts.length / 500));
  return pts
    .filter((_, i) => i % step === 0 || i === pts.length - 1)
    .map((p) => [Math.round(p.lon * 1e5) / 1e5, Math.round(p.lat * 1e5) / 1e5]);
}

/** The card shown when a shift ends. Earnings count only when typed for the shift's own day. */
export async function getClosingCard(shiftId: number) {
  const [shifts, entries, settings] = await Promise.all([getShifts(120), getEarningRows(), getSettings()]);
  const shift = shifts.find((s) => s.id === shiftId);
  if (!shift) return null;
  const end = shift.endedAt ?? new Date();
  const day = localDay(shift.startedAt);
  const { entered, count, ranged } = dayEntries(entries, day);
  const drives = (await getAllDrives().catch(() => [])).filter((d) => d.start >= shift.startedAt && d.start <= end);
  const kmDriven = drives.reduce((s, d) => s + d.km, 0);
  const goal = sNum(settings, "uber_weekly_goal");

  // The finish-line figure reuses the Playground's method: one evening like this one each week, against the plan.
  let daysCloser: number | null = null;
  let coveredAfterMin: number | null = null;
  if (entered > 0) {
    try {
      const page = await getMoneyPage();
      // "In profit after": the day's car costs (a day's share of payment and insurance, electricity and wear on the km driven) against the day's entered earnings spread evenly over the shift. Estimate.
      const minutesInShift = Math.max(0, Math.round((end.getTime() - shift.startedAt.getTime()) / 60_000));
      const wear = (sNum(settings, "wear_cents_per_km", 6) ?? 6) / 100;
      const dayCost =
        (page.planner.payment + page.costs.insuranceMonthly) / 30.4375 + kmDriven * (page.home.basis.elecPerKm + wear);
      if (!ranged && minutesInShift > 0 && dayCost > 0 && dayCost <= entered)
        coveredAfterMin = Math.max(1, Math.round((dayCost / entered) * minutesInShift));
      const { planner, home } = page;
      const usual = sampleEvenings(shifts, entries);
      const start = startingScenario(planner, usual.median, home.inputs.gas);
      const result = simulate({ ...planner, uberMonthly: planner.uberMonthly + entered * WEEKS_PER_MONTH });
      daysCloser = compareScenario(
        planner.withPlan,
        result,
        start.evenings,
        start.evenings + 1,
        home.asOf,
      ).daysPerEvening;
    } catch {
      daysCloser = null;
    }
  }

  return {
    id: shift.id,
    day,
    dayLabel: new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", {
      timeZone: "UTC",
      weekday: "short",
      month: "short",
      day: "numeric",
    }),
    minutes: Math.max(0, Math.round((end.getTime() - shift.startedAt.getTime()) / 60_000)),
    kmDriven,
    paidKm: shift.paidKm,
    deadKm: shift.paidKm != null ? Math.max(0, kmDriven - shift.paidKm) : null,
    entered,
    entries: count,
    ranged,
    weekEarned: weeklyEarnings(entries),
    goal,
    daysCloser,
    coveredAfterMin,
  };
}
export type ClosingCard = NonNullable<Awaited<ReturnType<typeof getClosingCard>>>;

/** When the open shift began, for the Live capsule on every page. */
export async function openShiftStart(): Promise<string | null> {
  const [open] = await read<{ started_at: Date }>(
    "select started_at from journal.shifts where ended_at is null limit 1",
  ).catch(() => []);
  return open ? open.started_at.toISOString() : null;
}
