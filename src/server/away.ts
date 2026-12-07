import "server-only";

import { type AwayRange, awaySet, parseAway } from "@/lib/away-mode";

import { getSettings } from "./journal-data";

export async function awayRanges(): Promise<AwayRange[]> {
  return parseAway((await getSettings()).away_days);
}

/** Every day the owner marked as away. Empty when none, which leaves every figure exactly as it was. */
export async function awayDays(): Promise<Set<string>> {
  return awaySet(await awayRanges());
}
