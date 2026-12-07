import "server-only";

import { read } from "./db";
import { getAllDrives, localDay } from "./drive-data";
import { getTrack } from "./drives";
import { chargeCost, getCharges, getCostBook, getEarnings, getPrices, today, TZ } from "./journal-data";
import { carId } from "./live";
import {
  emptyTotals,
  offsetDay,
  type Timeline,
  type TimelineDay,
  type TimelineKind,
  type TimelineSegment,
  type Totals,
} from "@/lib/timeline";

type Event = Omit<TimelineSegment, "totals">;
type Source = {
  kind: "drive" | "charge" | "state";
  id: number;
  a: Date;
  b: Date;
  name: string | null;
  km: number;
  kwh: number;
  start_battery: number | null;
  end_battery: number | null;
  power: number | null;
  speed: number | null;
  tag: string | null;
  open: boolean;
};
const plus = (a: Totals, b: Totals): Totals => ({
  km: a.km + b.km,
  kwh: a.kwh + b.kwh,
  cost: a.cost + b.cost,
  uber: a.uber + b.uber,
});
const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86400000;

async function bounds(day: string) {
  const [row] = await read<{ start: Date; end: Date; now: Date }>(
    `select ($1::date::timestamp at time zone $2) at time zone 'utc' as start,
      (($1::date+1)::timestamp at time zone $2) at time zone 'utc' as "end", now() at time zone 'utc' as now`,
    [day, TZ],
  );
  return row;
}

async function sources(start: Date, end: Date, now: Date) {
  return read<Source>(
    `select 'drive' as kind,d.id,d.start_date as a,coalesce(d.end_date,$4::timestamp) as b,
       coalesce(g.name,a.name,a.road,a.city) as name,case when d.distance>=0.2 then d.distance else 0 end::float as km,0::float as kwh,
       sp.battery_level as start_battery,ep.battery_level as end_battery,null::float as power,
       (d.distance*60/nullif(d.duration_min,0))::float as speed,t.tag,d.end_date is null as open
       from drives d
       left join positions sp on sp.id=d.start_position_id left join positions ep on ep.id=d.end_position_id
       left join addresses a on a.id=d.end_address_id left join geofences g on g.id=d.end_geofence_id
       left join journal.drive_tags t on t.drive_id=d.id
       where d.car_id=$1 and d.start_date<$3 and coalesce(d.end_date,$4)>$2
         and (d.end_date is not null or d.start_date>$4::timestamp-interval '12 hours')
     union all
     select 'charge',c.id,c.start_date,coalesce(c.end_date,$4::timestamp),coalesce(g.name,a.name,a.road,a.city),
       0::float,coalesce(c.charge_energy_added,0)::float,c.start_battery_level,c.end_battery_level,
       (c.charge_energy_added*60/nullif(c.duration_min,0))::float,null,null,c.end_date is null
       from charging_processes c left join addresses a on a.id=c.address_id left join geofences g on g.id=c.geofence_id
       where c.car_id=$1 and c.start_date<$3 and coalesce(c.end_date,$4)>$2
         and (c.end_date is not null or c.start_date>$4::timestamp-interval '12 hours')
     union all
     select 'state',s.id,s.start_date,coalesce(s.end_date,$4::timestamp),s.state::text,0,0,null,null,null,null,null,false
       from states s where s.car_id=$1 and s.start_date<$3 and coalesce(s.end_date,$4)>$2
     order by a`,
    [carId, start.toISOString().slice(0, -1), end.toISOString().slice(0, -1), now.toISOString().slice(0, -1)],
  );
}

export async function getTimeline(day: string): Promise<Timeline> {
  const b = await bounds(day);
  const [rows, prices, book, charges, earnings] = await Promise.all([
    sources(b.start, b.end, b.now),
    getPrices(),
    getCostBook(),
    getCharges(),
    getEarnings(),
  ]);
  const length = (+b.end - +b.start) / 1000;
  const now = Math.max(0, Math.min(length, (+b.now - +b.start) / 1000));
  const chargeById = new Map(charges.map((c) => [c.id, c]));
  const cursor = (time: Date) => (+time - +b.start) / 1000;
  const intervals = rows.map((r) => ({ ...r, from: cursor(r.a), to: cursor(r.b) }));
  const stops = [
    ...new Set([
      0,
      length,
      ...intervals.flatMap((r) => [Math.max(0, Math.min(length, r.from)), Math.max(0, Math.min(length, r.to))]),
    ]),
  ].sort((a, b) => a - b);
  let battery: number | null = null;
  let place: string | null = null;
  const segments: Event[] = [];
  for (let i = 1; i < stops.length; i++) {
    const start = stops[i - 1],
      end = stops[i];
    const active = intervals.filter((r) => r.from <= start && r.to >= end);
    const r =
      active.find((r) => r.kind === "drive") ??
      active.find((r) => r.kind === "charge") ??
      active.find((r) => r.kind === "state");
    const kind: TimelineKind =
      r?.kind === "drive" || r?.kind === "charge"
        ? r.kind
        : r?.name === "asleep"
          ? "asleep"
          : r?.name === "online"
            ? "parked"
            : "gap";
    const fromBattery = r?.start_battery ?? null;
    const toBattery = r?.end_battery ?? fromBattery;
    const interpolate = (t: number) =>
      r && fromBattery !== null && toBattery !== null && r.to > r.from
        ? fromBattery + ((toBattery - fromBattery) * (t - r.from)) / (r.to - r.from)
        : battery;
    // Drives and Charging assign a session to its Demo region start day. Keep the carryover
    // segment visible after midnight while assigning its figures only to its start day.
    const bookedLength = r && r.from >= 0 ? Math.min(r.to, length) - r.from : 0;
    const fraction = bookedLength > 0 ? (end - start) / bookedLength : 0;
    const c = r?.kind === "charge" ? chargeById.get(r.id) : undefined;
    const known = kind !== "gap";
    const next: Event = {
      kind,
      start,
      end,
      place: known ? (c?.atHome ? "Home" : r?.kind === "state" ? place : (r?.name ?? place)) : null,
      km: r?.kind === "drive" && !r.open ? (r.km ?? 0) * fraction : 0,
      kwh: r?.kind === "charge" && !r.open ? r.kwh * fraction : 0,
      cost: c ? chargeCost(c, prices, book).cost * fraction : 0,
      uber: 0,
      startBattery: known ? interpolate(start) : null,
      endBattery: known ? interpolate(end) : null,
      ...(r?.kind === "drive"
        ? { driveId: r.id, tag: r.tag, speed: r.speed }
        : r?.kind === "charge"
          ? { chargeId: r.id, power: r.power }
          : {}),
    };
    if (known) {
      battery = next.endBattery;
      place = next.place;
    } else {
      battery = null;
      place = null;
    }
    const last = segments.at(-1);
    if (
      last &&
      last.kind === next.kind &&
      last.driveId === next.driveId &&
      last.chargeId === next.chargeId &&
      last.place === next.place
    ) {
      Object.assign(last, plus(last, next), { end: next.end, endBattery: next.endBattery });
    } else segments.push(next);
  }
  const earned = earnings.reduce(
    (sum, e) => (e.start <= day && e.end >= day ? sum + (e.amount + e.tips) / (daysBetween(e.start, e.end) + 1) : sum),
    0,
  );
  const tagged = segments.filter((s) => s.tag === "uber");
  const uberSeconds = tagged.reduce((a, s) => a + s.end - s.start, 0);
  if (uberSeconds > 0) for (const s of tagged) s.uber = (earned * (s.end - s.start)) / uberSeconds;
  const unassigned = uberSeconds === 0 ? earned : 0;
  let totals = emptyTotals();
  const out = segments.map((s) => {
    totals = plus(totals, s);
    return { ...s, totals };
  });
  return { day, length, now, segments: out, totals: { ...totals, uber: totals.uber + unassigned } };
}

export async function getTimelineTrack(day: string) {
  const b = await bounds(day);
  const rows = (await sources(b.start, b.end, b.now)).filter((r) => r.kind === "drive");
  const points: { t: number; lon: number; lat: number }[] = [];
  const starts = rows.length
    ? await read<{ drive_id: number; first: Date }>(
        "select drive_id,min(date) as first from positions where car_id=$1 and drive_id=any($2::int[]) group by drive_id",
        [carId, rows.map((r) => r.id)],
      )
    : [];
  const first = new Map(starts.map((r) => [r.drive_id, +r.first]));
  for (const r of rows) {
    const track = await getTrack(r.id);
    const offset = ((first.get(r.id) ?? +r.a) - +b.start) / 1000;
    track.t.forEach((t, i) => {
      if (t + offset >= 0 && t + offset <= (+b.end - +b.start) / 1000)
        points.push({ t: t + offset, lon: track.lon[i], lat: track.lat[i] });
    });
  }
  points.sort((a, b) => a.t - b.t);
  const reduced =
    points.length > 12000
      ? Array.from({ length: 12000 }, (_, i) => points[Math.round((i * (points.length - 1)) / 11999)])
      : points;
  return { t: reduced.map((p) => p.t), lon: reduced.map((p) => p.lon), lat: reduced.map((p) => p.lat) };
}

export async function getTimelineDays(from: string, to: string): Promise<TimelineDay[]> {
  const [drives, charges] = await Promise.all([getAllDrives(), getCharges()]);
  const days = new Map<string, TimelineDay>();
  for (let day = from; day <= to && days.size < 62; day = offsetDay(day, 1))
    days.set(day, { day, km: 0, active: false });
  for (const drive of drives) {
    const row = days.get(localDay(drive.start));
    if (row) {
      row.km += drive.km;
      row.active = true;
    }
  }
  for (const charge of charges) {
    const row = days.get(charge.day);
    if (row) row.active = true;
  }
  return [...days.values()];
}

export async function timelineJumps() {
  const [drives, charges] = await Promise.all([getAllDrives(), getCharges()]);
  const last = drives[0];
  const longest = [...drives].sort((a, b) => b.km - a.km)[0];
  const charge = charges.at(-1);
  return [
    ...(last ? [{ label: "Last drive", day: localDay(last.start), id: last.id, kind: "drive" }] : []),
    ...(charge ? [{ label: "Last charge", day: charge.day, id: charge.id, kind: "charge" }] : []),
    ...(longest ? [{ label: "Longest trip", day: localDay(longest.start), id: longest.id, kind: "drive" }] : []),
  ];
}

export { today };
