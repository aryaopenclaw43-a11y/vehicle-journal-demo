/**
 * Expected entries (Work Order 8, B1 item 22): what the Journal knows should have been entered but has not been, three days after its date.
 * Only entries the owner really makes are expected:
 *  - Uber earnings for every week that had Uber-tagged drives;
 *  - home charging energy for days when TeslaMate was not recording (that is what the home-energy entry is for);
 *  - optionally, a home-energy entry in every completed month.
 * Loan and insurance payments are counted by themselves on their dates, so there is nothing to enter and they are never "missing".
 */
export type ExpectedRules = { grace: number; uber: boolean; homeGaps: boolean; homeMonthly: boolean };
export const DEFAULT_RULES: ExpectedRules = { grace: 3, uber: true, homeGaps: true, homeMonthly: false };

export type Missing = { id: string; day: string; label: string; detail: string } & (
  | { kind: "uber"; href: string }
  | { kind: "home-gap" | "home-month"; from: string; to: string }
);

const DAY_MS = 86_400_000;
const t = (d: string) => Date.parse(`${d}T12:00:00Z`);
const dayPlus = (d: string, n: number) => new Date(t(d) + n * DAY_MS).toISOString().slice(0, 10);
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Settings values to rules, with the default for anything missing or out of range. */
export function rulesFrom(get: (key: string) => unknown): ExpectedRules {
  const grace = get("expected_grace_days");
  const flag = (key: string, fallback: boolean) => (typeof get(key) === "boolean" ? (get(key) as boolean) : fallback);
  return {
    grace: typeof grace === "number" && Number.isInteger(grace) && grace >= 0 && grace <= 14 ? grace : DEFAULT_RULES.grace,
    uber: flag("expected_uber", DEFAULT_RULES.uber),
    homeGaps: flag("expected_home_gaps", DEFAULT_RULES.homeGaps),
    homeMonthly: flag("expected_home_monthly", DEFAULT_RULES.homeMonthly),
  };
}

/** A date is overdue once `grace` whole days have passed since it. */
export const overdue = (day: string, today: string, grace: number) => t(today) - t(day) >= grace * DAY_MS;

/** Uber-tagged drive days with no earnings entry covering them, one item per ledger week. */
export function missingUber(gaps: { day: string; count: number }[], today: string, grace: number, weekOf: (day: string) => string): Missing[] {
  const weeks = new Map<string, { days: string[]; drives: number }>();
  for (const { day, count } of gaps) {
    if (!overdue(day, today, grace)) continue;
    const week = weekOf(day);
    const w = weeks.get(week) ?? { days: [], drives: 0 };
    w.days.push(day);
    w.drives += count;
    weeks.set(week, w);
  }
  return [...weeks].map(([week, w]) => ({
    id: `uber:${week}`, kind: "uber" as const, day: week,
    label: `Uber earnings, week of ${short(week)}`,
    detail: `${plural(w.drives, "Uber-tagged drive")} on ${plural(w.days.length, "day")} with no earnings entry.`,
    href: "/money/entries?add=earnings",
  }));
}

/** Consecutive days into inclusive ranges. */
export function ranges(days: string[], withinMonth = false): { from: string; to: string }[] {
  const sorted = [...new Set(days)].sort();
  const out: { from: string; to: string }[] = [];
  for (const day of sorted) {
    const last = out[out.length - 1];
    if (last && dayPlus(last.to, 1) === day && (!withinMonth || day.slice(0, 7) === last.from.slice(0, 7))) last.to = day;
    else out.push({ from: day, to: day });
  }
  return out;
}

/** Days TeslaMate was not recording that no home-energy entry covers. */
export function missingHomeGaps(gapDays: string[], entries: { start: string; end: string }[], today: string, grace: number): Missing[] {
  const open = gapDays.filter((d) => overdue(d, today, grace) && !entries.some((e) => e.start <= d && d <= e.end));
  return ranges(open, true).map(({ from, to }) => ({
    id: `home-gap:${from}`, kind: "home-gap" as const, day: from,
    label: from === to ? `Home charging, ${short(from)}` : `Home charging, ${short(from)} to ${short(to)}`,
    detail: "TeslaMate was not recording on these days, so any home charging is unknown.",
    from, to,
  }));
}

/** Completed months from `firstMonth` with no home-energy entry. */
export function missingHomeMonths(entries: { start: string; end: string }[], firstMonth: string, today: string, grace: number): Missing[] {
  const out: Missing[] = [];
  for (let m = firstMonth; m < today.slice(0, 7); ) {
    const [y, mo] = m.split("-").map(Number);
    const end = `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
    if (overdue(end, today, grace) && !entries.some((e) => e.start.slice(0, 7) <= m && m <= e.end.slice(0, 7))) {
      out.push({
        id: `home-month:${m}`, kind: "home-month", day: `${m}-01`,
        label: `Home energy, ${new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" })}`,
        detail: "No home-energy entry for this month.", from: `${m}-01`, to: end,
      });
    }
    m = `${y + (mo === 12 ? 1 : 0)}-${String(mo === 12 ? 1 : mo + 1).padStart(2, "0")}`;
  }
  return out;
}
