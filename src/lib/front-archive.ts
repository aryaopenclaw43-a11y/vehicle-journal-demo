type DayEvent = { day: string; km?: number; kwh?: number };
export type BackIssue = { day: string; drives: number; charges: number; km: number; kwh: number };

const editionClock = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });

export function publicationWindow(at: Date) {
  const parts = Object.fromEntries(editionClock.formatToParts(at).map(({ type, value }) => [type, value]));
  const hour = Number(parts.hour);
  const edition = hour >= 18 ? "Evening" : hour >= 8 && hour < 12 ? "Morning" : null;
  return edition ? { day: `${parts.year}-${parts.month}-${parts.day}`, hour, edition } as const : null;
}

/** Only completed records can establish an issue. Never fill a past day with today's readings. */
export function backIssues(events: readonly DayEvent[], today: string, limit = 60): BackIssue[] {
  const days = new Map<string, BackIssue>();
  for (const event of events) {
    if (event.day >= today) continue;
    const day = days.get(event.day) ?? { day: event.day, drives: 0, charges: 0, km: 0, kwh: 0 };
    if (event.km != null) { day.drives++; day.km += event.km; }
    if (event.kwh != null) { day.charges++; day.kwh += event.kwh; }
    days.set(event.day, day);
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit);
}
