/**
 * Away mode (Work Order 8, B2 item 32): dates the owner marks as away (a holiday, the car at the body shop). Away days are dotted on
 * calendars, and streaks, usual figures and motivation lines leave them out. Totals and other existing figures never change.
 * Stored in the settings table (`away_days`), so there is no migration.
 */
export type AwayRange = { id: string; from: string; to: string; note: string };

export const MAX_RANGES = 50;
const MAX_DAYS = 800;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ms = 86_400_000;
const t = (d: string) => Date.parse(`${d}T12:00:00Z`);
export const dayPlus = (d: string, n: number) => new Date(t(d) + n * ms).toISOString().slice(0, 10);
export const validDay = (d: unknown): d is string => typeof d === "string" && DAY.test(d) && Number.isFinite(t(d)) && new Date(t(d)).toISOString().slice(0, 10) === d;

export function cleanNote(input: unknown): string {
  return typeof input === "string" ? input.replace(/\s+/g, " ").trim().slice(0, 60) : "";
}

export function parseAway(value: unknown): AwayRange[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { id, from, to, note } = item as Record<string, unknown>;
    return typeof id === "string" && /^a[a-z0-9]{1,12}$/.test(id) && validDay(from) && validDay(to) && from <= to
      ? [{ id, from, to, note: cleanNote(note) }]
      : [];
  }).slice(0, MAX_RANGES);
}

export function newAwayId(existing: readonly AwayRange[], seed: number = Date.now()): string {
  for (let n = seed; ; n++) {
    const id = `a${n.toString(36)}`.slice(0, 13);
    if (!existing.some((r) => r.id === id)) return id;
  }
}

/** Every day covered by the ranges (a range is capped so a typing slip cannot make an endless set). */
export function awaySet(ranges: readonly AwayRange[]): Set<string> {
  const days = new Set<string>();
  for (const r of ranges) {
    const span = Math.min(MAX_DAYS, Math.round((t(r.to) - t(r.from)) / ms) + 1);
    for (let i = 0; i < span; i++) days.add(dayPlus(r.from, i));
  }
  return days;
}

export const countAway = (away: ReadonlySet<string>, from: string, to: string) => {
  let n = 0;
  for (let d = from; d <= to; d = dayPlus(d, 1)) if (away.has(d)) n++;
  return n;
};

export const awayNote = (n: number) => (n > 0 ? `excluding ${n} away ${n === 1 ? "day" : "days"}` : "");

/**
 * Nights in a row, with away days skipped: an away day neither counts nor breaks a streak. `nights` holds the days that qualified.
 * Returns the current streak (ending last night or tonight), the longest run, the total, and how many away days were skipped inside the span.
 */
export function streaksWithAway(nights: ReadonlySet<string>, away: ReadonlySet<string>, now: string) {
  const counted = [...nights].filter((d) => !away.has(d)).sort();
  if (!counted.length) return { current: 0, longest: 0, total: 0, away: 0 };
  // Distance between two counted days, not counting away days in between: consecutive when every day between them is away.
  const joined = (a: string, b: string) => {
    for (let d = dayPlus(a, 1); d < b; d = dayPlus(d, 1)) if (!away.has(d)) return false;
    return true;
  };
  let longest = 1;
  let run = 1;
  for (let i = 1; i < counted.length; i++) {
    run = joined(counted[i - 1], counted[i]) ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  // Current: walk back from the latest night (tonight, or last night when tonight has not happened).
  const latest = counted[counted.length - 1];
  const reaches = joined(latest, dayPlus(now, 1)) || (nights.has(now) && latest === now) || (!nights.has(now) && joined(latest, now)) ;
  let current = 0;
  if (reaches) {
    current = 1;
    for (let i = counted.length - 1; i > 0 && joined(counted[i - 1], counted[i]); i--) current++;
  }
  return { current, longest, total: counted.length, away: countAway(away, counted[0], now) };
}

/** A week's goal, scaled to the days that were not away. Null when the whole week was away: the week is skipped, neither kept nor broken. */
export const weekGoal = (goal: number, awayDays: number) => (awayDays >= 7 ? null : (goal * (7 - awayDays)) / 7);
