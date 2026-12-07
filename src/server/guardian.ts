import "server-only";

import { dayOf, efficiencyDrift, KINDS, type Kind, longSilence, type Notice, overnightDrain, slowHomeCharging, tireLeak, weatherNotes } from "@/lib/guardian";

import type { Alert } from "./alerts";
import { read, write } from "./db";
import { getCharges, getSettings, sBool, TZ } from "./journal-data";
import { carId } from "./live";
import { averageTemps } from "./weather";

type Rec = { notice: Notice; first: string; last: string; seen: boolean; dismissed: boolean };
type State = { notices: Record<string, Rec> };

const KEEP_DAYS = 90;
const TTL = 10 * 60_000;
let cache: { at: number; value: Awaited<ReturnType<typeof compute>> } | null = null;
export const dropGuardianCache = () => {
  cache = null;
};

export async function loadState(): Promise<State> {
  const [row] = await read<{ value: State }>("select value from journal.settings where key = 'guardian_state'");
  return row?.value && typeof row.value === "object" && row.value.notices ? row.value : { notices: {} };
}
export async function saveState(s: State) {
  await write(
    `insert into journal.settings (key, value) values ('guardian_state', $1::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify(s)],
  );
}

/** Daily median pressure per tire, last 15 days, days with at least 20 readings. */
async function tireDays() {
  return read<{ day: string; fl: number; fr: number; rl: number; rr: number; n: number }>(
    `select (date at time zone 'utc' at time zone $2)::date::text as day,
            percentile_cont(0.5) within group (order by tpms_pressure_fl)::float as fl,
            percentile_cont(0.5) within group (order by tpms_pressure_fr)::float as fr,
            percentile_cont(0.5) within group (order by tpms_pressure_rl)::float as rl,
            percentile_cont(0.5) within group (order by tpms_pressure_rr)::float as rr,
            count(*)::int as n
       from positions
      where car_id = $1 and date >= now() - interval '15 days'
        and tpms_pressure_fl > 0 and tpms_pressure_fr > 0 and tpms_pressure_rl > 0 and tpms_pressure_rr > 0
      group by 1 having count(*) >= 20 order by 1`,
    [carId, TZ],
  );
}

/** Overnight parks like the Winter page uses: the last drive ends 17:00-03:00, the next starts 05:00-12:00, 6 to 20 hours apart. */
async function nights() {
  const rows = await read<{ park: Date; leave: Date; pct_park: number | null; pct_leave: number | null; charged: boolean; plugged: boolean | null }>(
    `with d as (
       select d.start_date, d.end_date, sp.battery_level as start_pct, ep.battery_level as end_pct,
              lead(d.start_date) over w as next_start, lead(sp.battery_level) over w as next_pct
         from drives d
         left join positions sp on sp.id = d.start_position_id
         left join positions ep on ep.id = d.end_position_id
        where d.car_id = $1 and d.distance >= 0.2
       window w as (order by d.start_date)
     )
     select d.end_date as park, d.next_start as leave, d.end_pct as pct_park, d.next_pct as pct_leave,
            exists (select 1 from charging_processes c
                     where c.car_id = $1 and c.start_date < d.next_start and coalesce(c.end_date, now() at time zone 'utc') > d.end_date) as charged,
            (select bool_or(p.plugged_in) from journal.plug_events p
              where p.at between (d.end_date at time zone 'utc') - interval '30 minutes' and (d.next_start at time zone 'utc')) as plugged
       from d
      where d.next_start is not null
        and d.next_start - d.end_date between interval '6 hours' and interval '20 hours'
        and extract(hour from d.end_date at time zone 'utc' at time zone 'UTC') not between 4 and 16
        and extract(hour from d.next_start at time zone 'utc' at time zone 'UTC') between 5 and 11`,
    [carId],
  );
  const temps = await averageTemps(rows.map((n) => ({ from: n.park, to: n.leave })));
  return rows.flatMap((n, i) =>
    temps[i] != null && n.pct_park != null && n.pct_leave != null
      ? [{ day: dayOf(n.leave.getTime()), loss: n.pct_park - n.pct_leave, hours: (n.leave.getTime() - n.park.getTime()) / 3_600_000, temp: temps[i] as number, kind: n.charged ? ("charged" as const) : n.plugged ? ("plugged" as const) : ("unplugged" as const) }]
      : [],
  );
}

async function driveWh() {
  const rows = await read<{ t: Date; km: number; wh: number; temp: number }>(
    `select d.start_date as t, d.distance::float as km, d.outside_temp_avg::float as temp,
            ((d.start_rated_range_km - d.end_rated_range_km) * c.efficiency * 1000 / d.distance)::float as wh
       from drives d join cars c on c.id = d.car_id
      where d.car_id = $1 and d.distance >= 3 and d.outside_temp_avg is not null
        and d.start_rated_range_km is not null and d.end_rated_range_km is not null`,
    [carId],
  );
  return rows.filter((r) => r.wh >= 60 && r.wh <= 450).map((r) => ({ ...r, t: r.t.getTime() }));
}

async function compute() {
  const now = Date.now();
  const [tires, nightRows, drives, charges, snaps, [snapTotal], [fc]] = await Promise.all([
    tireDays().catch(() => []),
    nights().catch(() => []),
    driveWh().catch(() => []),
    getCharges().catch(() => []),
    read<{ at: Date }>("select at from journal.vehicle_snapshots where at > now() - interval '3 days' order by at"),
    read<{ n: number }>("select count(*)::int as n from journal.vehicle_snapshots"),
    read<{ low: number | null; n: number }>("select min(temp_c)::float as low, count(*)::int as n from journal.weather_hourly where at > now() and at <= now() + interval '48 hours'"),
  ]);
  const home = charges.filter((c) => c.atHome && c.maxKw != null && c.kind !== "other").map((c) => ({ t: c.start.getTime(), kw: c.maxKw as number, kind: c.kind, added: c.added, minutes: c.minutes }));
  const day = dayOf(now);
  const found: Notice[] = [
    tireLeak(tires, now),
    overnightDrain(nightRows, now),
    efficiencyDrift(drives, now),
    slowHomeCharging(home, now),
    longSilence(snaps.map((s) => s.at.getTime()), now, snapTotal?.n ?? 0),
    ...weatherNotes(fc?.low ?? null, fc?.n ?? 0, day),
  ].filter((n): n is Notice => !!n);

  // What each detector had to work with, so an empty page can say why it is quiet.
  const coverage: { kind: Kind; ok: boolean; text: string }[] = [
    { kind: "tires", ok: tires.filter((d) => now - Date.parse(`${d.day}T12:00:00Z`) <= 14 * 86_400_000).length >= 6, text: `${tires.length} days of tire readings in the last 15 (needs 6)` },
    { kind: "drain", ok: nightRows.filter((n) => n.kind === "unplugged").length >= 6, text: `${nightRows.filter((n) => n.kind === "unplugged").length} unplugged overnight parks with a temperature (needs 5 in the same band)` },
    { kind: "efficiency", ok: drives.filter((d) => d.t >= now - 14 * 86_400_000).length >= 5, text: `${drives.filter((d) => d.t >= now - 14 * 86_400_000).length} drives of 3 km or more in the last 14 days (needs 5)` },
    { kind: "charging", ok: home.length >= 6, text: `${home.length} home charging sessions (needs 5 earlier ones)` },
    { kind: "silence", ok: (snapTotal?.n ?? 0) >= 96, text: `${snapTotal?.n ?? 0} dashboard snapshots (needs 96, a day's worth)` },
    { kind: "weather", ok: (fc?.n ?? 0) >= 24, text: `${fc?.n ?? 0} forecast hours for the next 48` },
  ];

  const settings = await getSettings();
  const state = await loadState();
  let dirty = false;
  const stamp = new Date(now).toISOString();
  for (const n of found) {
    const rec = state.notices[n.id];
    if (!rec) {
      state.notices[n.id] = { notice: n, first: stamp, last: stamp, seen: false, dismissed: false };
      dirty = true;
    } else if (rec.notice.detail !== n.detail || rec.notice.title !== n.title) {
      rec.notice = n;
      rec.last = stamp;
      dirty = true;
    }
  }
  for (const [id, rec] of Object.entries(state.notices)) {
    if (now - Date.parse(rec.last) > KEEP_DAYS * 86_400_000 && !found.some((n) => n.id === id)) {
      delete state.notices[id];
      dirty = true;
    }
  }
  if (dirty) await saveState(state).catch((e) => console.error("[guardian] save", e));
  const on = (k: Kind) => sBool(settings, `guardian_${k}`, true);
  const activeIds = new Set(found.map((n) => n.id));
  const recs = Object.values(state.notices).sort((a, b) => b.first.localeCompare(a.first));
  return { active: recs.filter((r) => activeIds.has(r.notice.id)), earlier: recs.filter((r) => !activeIds.has(r.notice.id)), coverage, enabled: Object.fromEntries(KINDS.map((k) => [k.kind, on(k.kind)])) as Record<Kind, boolean> };
}
export type GuardianView = Awaited<ReturnType<typeof compute>>;

export async function getGuardian(): Promise<GuardianView> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  const value = await compute();
  cache = { at: Date.now(), value };
  return value;
}

/** Notices for Needs attention: active, not yet opened on the Guardian page, not dismissed, not muted. They appear once. */
export async function guardianAlerts(): Promise<Alert[]> {
  const g = await getGuardian();
  return g.active
    .filter((r) => !r.seen && !r.dismissed && g.enabled[r.notice.kind])
    .map((r) => ({ id: `guardian-${r.notice.id}`, level: r.notice.level, title: r.notice.title, detail: r.notice.detail, href: "/car/guardian" }));
}
