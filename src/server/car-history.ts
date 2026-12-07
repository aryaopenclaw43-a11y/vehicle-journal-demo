import "server-only";

import { read } from "./db";
import { TZ } from "./journal-data";
import { carId } from "./live";

// Milestone 3, items C3 to C5. Everything here only reads.

// ---------- C3: service timeline ----------

export type TimelineItem = { id: number; label: string; kind: "done" | "due"; km: number; date: string | null; note: string | null };

export async function getServiceTimeline() {
  const [items, odo] = await Promise.all([
    read<{ id: number; label: string; every_km: number | null; every_months: number | null }>("select id, label, every_km, every_months from journal.service_items order by sort, id"),
    read<{ odometer: number | null }>("select odometer::float as odometer from positions where car_id = $1 order by date desc limit 1", [carId]),
  ]);
  const log = await read<{ item_id: number; done_on: string; odometer_km: number | null; note: string | null }>(
    "select item_id, done_on::text as done_on, odometer_km::float as odometer_km, note from journal.service_log order by done_on, id",
  );
  const label = new Map(items.map((i) => [i.id, i.label]));
  const out: TimelineItem[] = [];
  for (const l of log) if (l.odometer_km != null) out.push({ id: l.item_id, label: label.get(l.item_id) ?? "Service", kind: "done", km: l.odometer_km, date: l.done_on, note: l.note });
  const monthsOnly: { label: string; due: string }[] = [];
  for (const i of items) {
    const last = [...log].reverse().find((l) => l.item_id === i.id);
    if (i.every_km != null && last?.odometer_km != null) out.push({ id: i.id, label: i.label, kind: "due", km: last.odometer_km + i.every_km, date: null, note: null });
    else if (i.every_months != null && last) {
      const d = new Date(`${last.done_on}T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + i.every_months);
      monthsOnly.push({ label: i.label, due: d.toISOString().slice(0, 10) });
    }
  }
  return { odometer: odo[0]?.odometer ?? null, items: out.sort((a, b) => a.km - b.km), monthsOnly };
}

// ---------- C4: software update history ----------

export type SoftwareStep = { version: string; installed: Date; before: { wh: number | null; n: number }; after: { wh: number | null; n: number }; note: string };

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export async function getSoftwareHistory(): Promise<SoftwareStep[]> {
  const [ups, drives] = await Promise.all([
    read<{ version: string | null; start_date: Date }>("select version, start_date from updates where car_id = $1 and version is not null order by start_date", [carId]),
    read<{ at: Date; temp: number; wh: number }>(
      `select d.start_date as at, d.outside_temp_avg::float as temp,
              ((d.start_rated_range_km - d.end_rated_range_km) * c.efficiency * 1000 / d.distance)::float as wh
         from drives d join cars c on c.id = d.car_id
        where d.car_id = $1 and d.distance > 3 and d.outside_temp_avg is not null
          and d.start_rated_range_km is not null and d.end_rated_range_km is not null`,
      [carId],
    ),
  ]);
  const good = drives.filter((d) => d.wh >= 60 && d.wh <= 450);
  const DAY = 86_400_000;
  // Only drives within 5 degrees of the temperature on both sides, so a colder month does not look like a worse update.
  return ups.map((u) => {
    const t = u.start_date.getTime();
    const before = good.filter((d) => d.at.getTime() < t && d.at.getTime() >= t - 30 * DAY);
    const after = good.filter((d) => d.at.getTime() >= t && d.at.getTime() < t + 30 * DAY);
    const mb = median(before.map((d) => d.temp));
    const ma = median(after.map((d) => d.temp));
    const mid = mb != null && ma != null ? (mb + ma) / 2 : null;
    const similar = (rows: typeof good) => (mid == null ? [] : rows.filter((d) => Math.abs(d.temp - mid) <= 5));
    const b = similar(before);
    const a = similar(after);
    const enough = b.length >= 5 && a.length >= 5;
    return {
      version: u.version as string,
      installed: u.start_date,
      before: { wh: median(b.map((d) => d.wh)), n: b.length },
      after: { wh: median(a.map((d) => d.wh)), n: a.length },
      note: enough ? "" : "Too little data to compare: it needs at least 5 drives at similar temperatures on each side.",
    };
  });
}

// ---------- C5: sleep and wake ----------

export type Segment = { from: number; to: number; kind: "asleep" | "online" | "offline" | "driving" | "charging" };
export type SleepDay = { day: string; segments: Segment[]; asleepPct: number; wakeups: number };

export async function getSleepDays(days = 14): Promise<SleepDay[]> {
  const rows = await read<{ day: string; kind: string; a: number; b: number }>(
    `with days as (select g::date as day from generate_series((now() at time zone $2)::date - ($3::int - 1), (now() at time zone $2)::date, interval '1 day') g),
          ev as (
            select state::text as kind, start_date as s, coalesce(end_date, now() at time zone 'utc') as e from states where car_id = $1 and state in ('asleep', 'online', 'offline')
            union all select 'driving', start_date, coalesce(end_date, now() at time zone 'utc') from drives where car_id = $1 and (end_date is not null or start_date > now() - interval '1 day')
            union all select 'charging', start_date, coalesce(end_date, now() at time zone 'utc') from charging_processes where car_id = $1 and (end_date is not null or start_date > now() - interval '1 day')),
          b as (select day, ((day::timestamp at time zone $2) at time zone 'utc') as t0, (((day + 1)::timestamp at time zone $2) at time zone 'utc') as t1 from days)
     select b.day::text as day, ev.kind,
            (extract(epoch from greatest(ev.s, b.t0) - b.t0) / 60)::float as a,
            (extract(epoch from least(ev.e, b.t1) - b.t0) / 60)::float as b
       from b join ev on ev.s < b.t1 and ev.e > b.t0
      order by b.day, a`,
    [carId, TZ, days],
  );
  const wakes = await read<{ day: string; n: number }>(
    `select (start_date at time zone 'utc' at time zone $2)::date::text as day, count(*)::int as n
       from states s where car_id = $1 and state = 'online'
        and exists (select 1 from states p where p.car_id = s.car_id and p.end_date = s.start_date and p.state = 'asleep')
        and start_date > now() - ($3::int || ' days')::interval group by 1`,
    [carId, TZ, days],
  );
  const by = new Map<string, Segment[]>();
  for (const r of rows) {
    const list = by.get(r.day) ?? [];
    list.push({ from: Math.max(0, r.a), to: Math.min(1440, r.b), kind: r.kind as Segment["kind"] });
    by.set(r.day, list);
  }
  const wk = new Map(wakes.map((w) => [w.day, w.n]));
  return [...by]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, segments]) => {
      const asleep = segments.filter((s) => s.kind === "asleep").reduce((t, s) => t + Math.max(0, s.to - s.from), 0);
      return { day, segments, asleepPct: Math.min(100, (asleep / 1440) * 100), wakeups: wk.get(day) ?? 0 };
    });
}
