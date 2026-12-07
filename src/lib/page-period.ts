/**
 * The period a page is showing, for the Time rail's bracket (Work Order 8, item 137).
 * Pages without a period of their own (the Money overview, a single drive) return null rather than a guess.
 */
export type PagePeriod = { from: string; to: string; label: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const dayPlus = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const monthEnd = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
};
const BACK: Record<string, number> = { today: 0, "2d": 1, "1w": 6, "1m": 29 };

export function pagePeriod(path: string, get: (name: string) => string | null, today: string, rewind?: string): PagePeriod | null {
  // Rewind replaces the normal page with a recorded snapshot for this date.
  if (rewind) {
    return ["/", "/money", "/battery", "/charging", "/drives"].includes(path)
      ? { from: rewind, to: rewind, label: `the recorded date ${rewind}` }
      : null;
  }
  if (path === "/drives") {
    const p = get("p") ?? "1w";
    const from = get("from");
    const to = get("to");
    if (p === "custom" && from && to && DAY.test(from) && DAY.test(to)) {
      const [a, b] = from <= to ? [from, to] : [to, from];
      return { from: a, to: b, label: `${a} to ${b}` };
    }
    const back = BACK[p] ?? BACK["1w"];
    return { from: dayPlus(today, -back), to: today, label: back === 0 ? "today" : `the last ${back + 1} days` };
  }
  if (path === "/charging" || path === "/recap") {
    const requested = get("month");
    const fallback = path === "/recap" ? dayPlus(`${today.slice(0, 7)}-01`, -1).slice(0, 7) : today.slice(0, 7);
    const month = requested && MONTH.test(requested) ? requested : fallback;
    return { from: `${month}-01`, to: monthEnd(month), label: month };
  }
  const year = path.match(/^\/year\/(\d{4})$/)?.[1];
  if (year) return { from: `${year}-01-01`, to: `${year}-12-31`, label: year };
  if (path === "/") return { from: today, to: today, label: "today" };
  return null;
}

/** Position of a period on a rail that runs from `start` to `end`, as percentages, clipped to the rail. Null when it lies wholly outside. */
export function railSpan(period: PagePeriod, start: string, end: string): { top: number; bottom: number } | null {
  const t = (d: string) => Date.parse(`${d}T12:00:00Z`);
  const total = Math.max(1, t(end) - t(start));
  if (period.to < start || period.from > end) return null;
  const a = Math.max(0, ((t(period.from) - t(start)) * 100) / total);
  const b = Math.min(100, ((t(period.to) - t(start)) * 100) / total);
  return { top: a, bottom: Math.max(a, b) };
}

