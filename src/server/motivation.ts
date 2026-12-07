import "server-only";

import type { DriveReason } from "@/lib/motivation";
import { countAway, weekGoal } from "@/lib/away-mode";
import { simulate } from "@/lib/planner";
import { compareScenario, startingScenario, WEEKS_PER_MONTH } from "@/lib/whatif";
import { sNum, sStr, type Settings, today, TZ } from "./journal-data";
import { awayDays } from "./away";
import type { MoneyPage } from "./money";
import { sampleEvenings } from "./playground";
import { getEarningRows, getShifts, periodRange, share, weeklyEarnings } from "./uber";
import { attachments, isPreviewPhoto } from "./vault/attachments";

const shiftDay = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function driveReason(settings: Settings): Promise<DriveReason | null> {
  if (settings.home_motivation === false) return null;
  const text = sStr(settings, "why_i_drive", "").trim();
  const id = sStr(settings, "why_i_drive_photo", "");
  const photo = id && (await attachments().catch(() => [])).some((row) => row.id === id && isPreviewPhoto(row)) ? id : null;
  return text || photo ? { text, photo } : null;
}

export async function getMotivation({ home, planner }: MoneyPage) {
  const [entries, shifts, away] = await Promise.all([getEarningRows(), getShifts(120), awayDays()]);
  // Away days (Settings > Away mode) are left out of the usual evening and of the weekly-goal streak. With none marked nothing changes.
  const usual = sampleEvenings(shifts.filter((shift) => !away.has(shift.startedAt.toLocaleDateString("en-CA", { timeZone: TZ }))), entries);
  const goal = sNum(home.inputs.settings, "uber_weekly_goal");
  const weekEarned = weeklyEarnings(entries);
  const week = periodRange("week");
  let streak = 0;
  if (goal != null && goal > 0 && entries.length) {
    const thisGoal = weekGoal(goal, countAway(away, week.from, week.to));
    if (thisGoal != null && weekEarned >= thisGoal) streak++;
    const firstDay = entries[0].start;
    for (let from = shiftDay(week.from, -7); shiftDay(from, 6) >= firstDay; from = shiftDay(from, -7)) {
      const to = shiftDay(from, 6);
      const earned = entries.reduce((sum, entry) => sum + share(entry, from, to, "amount") + share(entry, from, to, "tips"), 0);
      const needed = weekGoal(goal, countAway(away, from, to));
      if (needed == null) continue;
      if (earned < needed) break;
      streak++;
    }
  }
  const contribution = home.month.gasSaved + planner.savePct / 100 * planner.uberThisMonth;
  const savedPerEvening = usual.median == null ? null : (planner.savePct / 100) * usual.median;
  const target = planner.lumpSum;
  const eveningsLeft = target > 0 && savedPerEvening && savedPerEvening > 0 && contribution < target
    ? Math.ceil((target - Math.max(0, contribution)) / savedPerEvening) : null;
  let daysPerEvening: number | null = null;
  if (usual.median != null && usual.median > 0) {
    const start = startingScenario(planner, usual.median, home.inputs.gas);
    const result = simulate({ ...planner, uberMonthly: planner.uberMonthly + usual.median * WEEKS_PER_MONTH });
    daysPerEvening = compareScenario(planner.withPlan, result, start.evenings, start.evenings + 1, home.asOf).daysPerEvening;
  }
  return { usual, goal, weekEarned, streak, away: countAway(away, shiftDay(today(), -55), today()), contribution, target, eveningsLeft, savedPerEvening, daysPerEvening,
    open: shifts.some((shift) => shift.endedAt === null) };
}

export type Motivation = Awaited<ReturnType<typeof getMotivation>>;
