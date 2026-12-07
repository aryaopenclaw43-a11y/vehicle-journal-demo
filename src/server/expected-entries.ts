import "server-only";

import { type ExpectedRules, type Missing, missingHomeGaps, missingHomeMonths, missingUber, rulesFrom } from "@/lib/expected-entries";
import { ledgerWeek } from "@/lib/ledger";

import { getDataGaps } from "./data-gaps";
import { getLedger } from "./entries";
import { getHomeEnergy, getSettings, sStr, today, TZ } from "./journal-data";

/** A recording gap this long or longer counts as days when home charging may have gone unrecorded. */
const HOME_GAP_MINUTES = 360;
const localDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

function gapDays(gaps: { start: Date; end: Date; minutes: number }[]) {
  const days = new Set<string>();
  for (const g of gaps) {
    if (g.minutes < HOME_GAP_MINUTES) continue;
    const last = localDay(g.end);
    for (let t = g.start.getTime(), n = 0; n < 60; t += 86_400_000, n++) {
      const d = localDay(new Date(t));
      days.add(d);
      if (d >= last) break;
    }
  }
  return [...days];
}

/** Everything expected but not entered yet, newest first, under the owner's schedule from Settings > Expected entries. */
export async function getExpected(): Promise<{ rules: ExpectedRules; items: Missing[] }> {
  const settings = await getSettings();
  const rules = rulesFrom((key) => settings[key]);
  const now = today();
  const items: Missing[] = [];
  const [ledger, entries, gaps] = await Promise.all([
    rules.uber ? getLedger() : null,
    rules.homeGaps || rules.homeMonthly ? getHomeEnergy() : [],
    rules.homeGaps ? getDataGaps(180).catch(() => []) : [],
  ]);
  if (rules.uber && ledger) items.push(...missingUber(ledger.gaps, now, rules.grace, ledgerWeek));
  if (rules.homeGaps) items.push(...missingHomeGaps(gapDays(gaps), entries, now, rules.grace));
  if (rules.homeMonthly) items.push(...missingHomeMonths(entries, sStr(settings, "goal_start_date", "2030-01-01").slice(0, 7), now, rules.grace));
  return { rules, items: items.sort((a, b) => b.day.localeCompare(a.day)) };
}

// The list is read on every page by the Needs attention strip. The recording-gap query is slow, so the strip uses a ten-minute copy.
let cached: { at: number; items: Missing[] } | null = null;
export async function expectedForAlerts(): Promise<Missing[]> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.items;
  const { items } = await getExpected();
  cached = { at: Date.now(), items };
  return items;
}
