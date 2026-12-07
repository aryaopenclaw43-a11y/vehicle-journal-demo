import "server-only";

import { type DataGap, getDataGaps } from "./data-gaps";
import { read } from "./db";
import { getSettings, TZ } from "./journal-data";
import { carId } from "./live";

const MIN_MINUTES = 60;
const stamp = (d: Date) => d.toLocaleString("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
const length = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m`;
const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

export type Outage = { id: string; start: Date; end: Date; minutes: number };

/** TeslaMate's and the Journal's own gaps overlap when the whole PC was off; merge them into one outage each. */
export function mergeOutages(gaps: DataGap[]): Outage[] {
  const sorted = gaps.filter((g) => g.minutes >= MIN_MINUTES).sort((a, b) => a.start.getTime() - b.start.getTime());
  const out: Outage[] = [];
  for (const g of sorted) {
    const last = out[out.length - 1];
    if (last && g.start.getTime() <= last.end.getTime()) {
      if (g.end > last.end) last.end = g.end;
      last.minutes = Math.round((last.end.getTime() - last.start.getTime()) / 60_000);
    } else out.push({ id: g.start.toISOString().slice(0, 16), start: g.start, end: g.end, minutes: g.minutes });
  }
  return out.reverse();
}

export async function handledOutages(): Promise<Set<string>> {
  const s = await getSettings();
  const v = s.outage_handled;
  return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
}

/** The latest outage that ended in the last three days and has not been dismissed, with what it probably cost. */
export async function getOutageCard() {
  const [gaps, handled] = await Promise.all([getDataGaps(5), handledOutages()]);
  const o = mergeOutages(gaps).find((x) => Date.now() - x.end.getTime() <= 3 * 86_400_000 && !handled.has(x.id));
  if (!o) return null;
  const [before, after] = await Promise.all([
    read<{ odo: number | null; bat: number | null }>("select odometer::float as odo, battery_level as bat from positions where car_id = $1 and date <= $2 order by date desc limit 1", [carId, o.start]),
    read<{ odo: number | null; bat: number | null }>("select odometer::float as odo, battery_level as bat from positions where car_id = $1 and date >= $2 order by date asc limit 1", [carId, o.end]),
  ]);
  const [shifts, earnings] = await Promise.all([
    read<{ n: number }>("select count(*)::int as n from journal.shifts where started_at < $2 and coalesce(ended_at, now()) > $1", [o.start, o.end]),
    read<{ n: number }>("select count(*)::int as n from journal.uber_earnings where period_start <= $2::date and period_end >= $1::date", [day(o.start), day(o.end)]),
  ]);
  const km = before[0]?.odo != null && after[0]?.odo != null ? Math.max(0, after[0].odo - before[0].odo) : null;
  const bat = before[0]?.bat != null && after[0]?.bat != null ? { from: before[0].bat, to: after[0].bat } : null;
  return {
    id: o.id,
    text: `The PC was off from ${stamp(o.start)} to ${stamp(o.end)} (${length(o.minutes)}).`,
    day: day(o.start),
    km: km != null ? Math.round(km * 10) / 10 : null,
    bat,
    charged: bat != null && bat.to - bat.from >= 4,
    shifts: shifts[0]?.n ?? 0,
    earnings: earnings[0]?.n ?? 0,
  };
}
export type OutageCard = NonNullable<Awaited<ReturnType<typeof getOutageCard>>>;

/** Every outage of the last year with whether it was handled, and the uptime for this and last month. */
export async function getOutageList() {
  const [gaps, handled] = await Promise.all([getDataGaps(365), handledOutages()]);
  const list = mergeOutages(gaps);
  const monthUptime = (offset: number) => {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth() - offset;
    const from = new Date(Date.UTC(y, m, 1));
    const to = offset === 0 ? now : new Date(Date.UTC(y, m + 1, 1));
    const total = (to.getTime() - from.getTime()) / 60_000;
    const down = list.reduce((s, o) => s + Math.max(0, (Math.min(o.end.getTime(), to.getTime()) - Math.max(o.start.getTime(), from.getTime())) / 60_000), 0);
    return { label: from.toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" }), pct: total > 0 ? Math.max(0, (1 - down / total) * 100) : null };
  };
  return {
    outages: list.map((o) => ({ id: o.id, label: `${stamp(o.start)} to ${stamp(o.end)}`, length: length(o.minutes), minutes: o.minutes, handled: handled.has(o.id) })),
    uptime: [monthUptime(0), monthUptime(1)],
  };
}
