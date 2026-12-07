import "server-only";

import { routeMark, type RouteMark } from "@/lib/route-signature";
import { read } from "./db";
import { getAllDrives, localParts } from "./drive-data";
import type { DriveItem } from "./drives";
import { carId } from "./live";

export type Run = { drive: DriveItem; cells: [number, number][]; keys: Set<string>; from: [number, number]; to: [number, number] };
export type RouteGroup = { id: number; name: string; seed: Run; runs: Run[] };
type Track = { drive_id: number; points: [number, number][]; first_x: number; first_y: number; last_x: number; last_y: number };
const close = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 3;
export const sameEnds = (a: Run, b: Run) => close(a.from, b.from) && close(a.to, b.to);
export function overlap(a: Run, b: Run) {
  const small = a.keys.size <= b.keys.size ? a.keys : b.keys;
  const large = small === a.keys ? b.keys : a.keys;
  let shared = 0;
  for (const key of small) if (large.has(key)) shared++;
  return shared / (small.size + large.size - shared);
}

let cached: { until: number; value: Promise<Run[]> } | undefined;
export function getRuns() {
  if (cached && Date.now() < cached.until) return cached.value;
  const value = Promise.all([getAllDrives(), read<Track>(`
      select t.drive_id, t.first_x, t.first_y, t.last_x, t.last_y,
        jsonb_agg(jsonb_build_array(c.x,c.y) order by c.passage) as points
      from journal.indexed_tracks t join journal.track_cells c on c.drive_id = t.drive_id
      join drives d on d.id = t.drive_id and d.car_id = $1
      where t.deleted_at is null and c.deleted_at is null
      group by t.drive_id having count(*) >= 5
    `, [carId])]).then(([drives, tracks]) => {
    const byId = new Map(drives.map((d) => [d.id, d]));
    return tracks.flatMap<Run>((t) => {
      const drive = byId.get(t.drive_id);
      return drive ? [{ drive, cells: t.points, keys: new Set(t.points.map(([x, y]) => `${x}:${y}`)), from: [t.first_x, t.first_y], to: [t.last_x, t.last_y] }] : [];
    }).sort((a, b) => +a.drive.start - +b.drive.start || a.drive.id - b.drive.id);
  }).catch((e) => { if (cached?.value === value) cached = undefined; throw e; });
  cached = { until: Date.now() + 25_000, value };
  return value;
}

export async function getRouteLibrary() {
  const [runs, names] = await Promise.all([getRuns(), read<{ id: number; name: string }>("select id,name from journal.routes where deleted_at is null")]);
  const labels = new Map(names.map((n) => [n.id, n.name]));
  const groups: RouteGroup[] = [];
  for (const run of runs) {
    let best: RouteGroup | undefined;
    let score = 0.55;
    for (const group of groups) {
      if (!sameEnds(group.seed, run)) continue;
      const similarity = overlap(group.seed, run);
      if (similarity >= score) { best = group; score = similarity; }
    }
    if (best) best.runs.push(run);
    else {
      const { id, from, to } = run.drive;
      groups.push({ id, name: labels.get(id) ?? (from && to ? `${from} → ${to}` : "Unnamed route"), seed: run, runs: [run] });
    }
  }
  return groups.filter((g) => g.runs.length >= 2).sort((a, b) => b.runs.length - a.runs.length || a.id - b.id);
}

export async function getSimilarRuns(id: number) {
  const runs = await getRuns();
  const target = runs.find((r) => r.drive.id === id);
  if (!target) return null;
  const hour = localParts(target.drive.start).hour;
  const matches = runs.flatMap((r) => {
    if (r.drive.start >= target.drive.start || r.drive.km <= 0 || !sameEnds(target, r)) return [];
    const shared = overlap(target, r);
    if (shared < 0.35) return [];
    const h = Math.abs(localParts(r.drive.start).hour - hour);
    const length = Math.min(target.drive.km, r.drive.km) / Math.max(target.drive.km, r.drive.km);
    return [{ drive: r.drive, shared, score: 0.75 * shared + 0.15 * length + 0.1 * (1 - Math.min(h, 24 - h) / 12) }];
  }).sort((a, b) => b.score - a.score || +b.drive.start - +a.drive.start).slice(0, 5);
  return { drive: target.drive, matches };
}

export async function getRouteMarks(driveIds: number[]) {
  const selected = new Set(driveIds);
  const marks = new Map<number, RouteMark>();
  if (!selected.size) return marks;
  for (const group of await getRouteLibrary()) {
    const runs = group.runs.filter(({ drive }) => selected.has(drive.id));
    if (!runs.length) continue;
    const mark = routeMark(group.id, group.seed.cells);
    for (const { drive } of runs) marks.set(drive.id, mark);
  }
  return marks;
}

export function groupJourneys(drives: DriveItem[], gapMinutes: number) {
  const groups: DriveItem[][] = [];
  for (const drive of [...drives].sort((a, b) => +a.start - +b.start)) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    const pause = previous ? (+drive.start - +previous.end) / 60_000 : -1;
    if (group && pause >= 0 && pause < gapMinutes) group.push(drive);
    else groups.push([drive]);
  }
  return groups.reverse();
}

export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}
