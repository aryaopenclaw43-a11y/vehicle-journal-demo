export type TripDrive = {
  id: number; startDay: string; endDay: string; start: number; end: number; km: number;
  fromKm: number | null; toKm: number | null; farthestKm: number | null;
};
export type RoadTrip = { drives: TripDrive[]; km: number; farthestKm: number | null; overnight: boolean; returned: boolean; name?: string };
export type SavedRoadTrip = { driveIds: number[]; name?: string };
export type TripEdit = { type: "rename"; name: string } | { type: "split" | "merge"; at: number };
export type TripPoint = { driveId: number; lat: number; lon: number };

export function tripTitle(trip: RoadTrip) {
  return trip.name ?? (trip.overnight ? "Overnight road trip" : trip.farthestKm != null && trip.farthestKm > 150 ? "Long road trip" : "Road trip");
}

/** Fit each drive to a shared extent without drawing connecting lines across gaps. */
export function tripTrail(points: readonly TripPoint[], width: number, height: number, inset: number) {
  if (points.length < 2) return [];
  const factor = Math.cos(points[0].lat * Math.PI / 180);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const lines = new Map<number, [number, number][]>();
  for (const { driveId, lat, lon } of points) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const x = lon * factor;
    minX = Math.min(x, minX);
    maxX = Math.max(x, maxX);
    minY = Math.min(lat, minY);
    maxY = Math.max(lat, maxY);
    const line = lines.get(driveId) ?? [];
    if (!lines.has(driveId)) lines.set(driveId, line);
    line.push([x, lat]);
  }
  const scale = Math.min((width - 2 * inset) / Math.max(1e-8, maxX - minX), (height - 2 * inset) / Math.max(1e-8, maxY - minY));
  return [...lines].flatMap(([driveId, line]) => line.length < 2 ? [] : [{
    driveId,
    points: line.map(([x, y]) => `${(width / 2 + (x - (minX + maxX) / 2) * scale).toFixed(2)},${(height / 2 - (y - (minY + maxY) / 2) * scale).toFixed(2)}`).join(" "),
  }]);
}

export function summarizeRoadTrip(drives: TripDrive[], homeRadiusKm: number, name?: string): RoadTrip {
  const stops = drives.flatMap((drive) => drive.farthestKm == null ? [] : [drive.farthestKm]);
  const endKm = drives.at(-1)?.toKm;
  return {
    drives,
    name,
    km: drives.reduce((total, drive) => total + drive.km, 0),
    farthestKm: stops.length ? Math.max(...stops) : null,
    overnight: drives.some((drive, index) => {
      const prev = drives[index - 1];
      return prev?.toKm != null && prev.toKm > homeRadiusKm && drive.fromKm != null && drive.fromKm > homeRadiusKm &&
        prev.endDay < drive.startDay && drive.start - prev.end >= 4 * 3_600_000;
    }),
    returned: endKm != null && endKm <= homeRadiusKm,
  };
}

export function applyTripEdit(trips: RoadTrip[], saved: SavedRoadTrip[], id: number, edit: TripEdit) {
  const index = trips.findIndex((trip) => trip.drives[0]?.id === id);
  if (index < 0) return null;
  const trip = trips[index];
  const driveIds = trip.drives.map((d) => d.id);
  let replacements: SavedRoadTrip[];
  let replaced = driveIds;
  if (edit.type === "rename") {
    const name = edit.name.trim();
    if (!name || name.length > 100) return null;
    replacements = [{ driveIds, name }];
  } else if (edit.type === "split") {
    const index = driveIds.indexOf(edit.at);
    if (index <= 0) return null;
    replacements = [{ driveIds: driveIds.slice(0, index), name: trip.name }, { driveIds: driveIds.slice(index) }];
  } else {
    const neighbor = [trips[index - 1], trips[index + 1]].find((t) => t?.drives[0]?.id === edit.at);
    if (!neighbor) return null;
    replaced = [...trip.drives, ...neighbor.drives].sort((a, b) => a.start - b.start || a.id - b.id).map((d) => d.id);
    replacements = [{ driveIds: replaced, name: trip.name ?? neighbor.name }];
  }
  const replacedIds = new Set(replaced);
  return {
    id: replacements[0].driveIds[0],
    saved: [...saved.filter((group) => !group.driveIds.some((driveId) => replacedIds.has(driveId))), ...replacements],
  };
}

/**
 * A candidate starts when a recorded drive leaves home. Return, or a later recorded departure
 * after a gap, closes it. An overnight needs two recorded drives around an away stop.
 */
export function detectRoadTrips(input: readonly TripDrive[], homeRadiusKm: number): RoadTrip[] {
  const trips: RoadTrip[] = [];
  let current: RoadTrip | null = null;
  const finish = () => {
    if (current && (current.overnight || (current.farthestKm ?? 0) > 150)) trips.push(current);
    current = null;
  };
  for (const drive of [...input].sort((a, b) => a.start - b.start)) {
    const fromHome = drive.fromKm != null && drive.fromKm <= homeRadiusKm;
    const atHome = drive.toKm != null && drive.toKm <= homeRadiusKm;
    if (fromHome) finish();
    if (!current && !fromHome) continue;
    current ??= { drives: [], km: 0, farthestKm: null, overnight: false, returned: false };
    const previous = current.drives.at(-1);
    if (previous && previous.toKm != null && previous.toKm > homeRadiusKm && drive.fromKm != null && drive.fromKm > homeRadiusKm &&
      previous.endDay < drive.startDay && drive.start - previous.end >= 4 * 3_600_000) current.overnight = true;
    current.drives.push(drive);
    current.km += drive.km;
    if (drive.farthestKm != null) current.farthestKm = Math.max(current.farthestKm ?? 0, drive.farthestKm);
    if (atHome) { current.returned = true; finish(); }
  }
  finish();
  return trips.reverse();
}

export function missionFacts<T extends { km: number; whKm: number | null; temp: number | null }>(drives: readonly T[]) {
  const measured = drives.filter((d): d is T & { whKm: number } => d.whKm != null && Number.isFinite(d.whKm) && d.whKm >= 0);
  const temperatures = drives.flatMap((d) => d.temp == null ? [] : [d.temp]);
  return {
    energyKwh: measured.length ? measured.reduce((kwh, drive) => kwh + drive.km * drive.whKm / 1000, 0) : null,
    coveredDrives: measured.length,
    coldest: temperatures.length ? Math.min(...temperatures) : null,
    warmest: temperatures.length ? Math.max(...temperatures) : null,
    mostEfficient: measured.reduce<(typeof measured)[number] | null>((best, drive) => !best || drive.whKm < best.whKm ? drive : best, null),
    leastEfficient: measured.reduce<(typeof measured)[number] | null>((worst, drive) => !worst || drive.whKm > worst.whKm ? drive : worst, null),
  };
}

export function missionTimeline<D extends { id: number; start: number; end: number }, C extends { id: number; start: Date }>(drives: D[], charges: C[]) {
  if (!drives.length) return [];
  const start = drives[0].start;
  const end = drives.at(-1)?.end ?? start;
  return [
    ...drives.map((drive) => ({ kind: "drive" as const, time: drive.start, drive })),
    ...charges.filter((charge) => charge.start.getTime() >= start && charge.start.getTime() <= end)
      .map((charge) => ({ kind: "charge" as const, time: charge.start.getTime(), charge })),
  ].sort((a, b) => a.time - b.time);
}
