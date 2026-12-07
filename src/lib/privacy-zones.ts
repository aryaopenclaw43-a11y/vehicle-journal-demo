/**
 * Privacy zones (Work Order 8, B2 item 31): circles the owner draws around places to protect, such as home or a friend's house.
 * Posters, cards and exports start and end a trail at the circle's edge instead of at the door. Stored in the settings table (`privacy_zones`).
 */
export type Zone = { id: string; name: string; lat: number; lon: number; radius: number };

export const MAX_ZONES = 10;
export const MIN_RADIUS = 50;
export const MAX_RADIUS = 1000;
export const DEFAULT_RADIUS = 150;

export function cleanZoneName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.replace(/\s+/g, " ").trim();
  // biome-ignore lint/suspicious/noControlCharactersInRegex: reject control characters in a typed name
  return text.length >= 1 && text.length <= 40 && !/[\u0000-\u001f\u007f]/.test(text) ? text : null;
}

export const validRadius = (r: unknown): r is number => typeof r === "number" && Number.isInteger(r) && r >= MIN_RADIUS && r <= MAX_RADIUS;
export const validPosition = (lat: unknown, lon: unknown) =>
  typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

export function parseZones(value: unknown): Zone[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { id, name, lat, lon, radius } = item as Record<string, unknown>;
    return typeof id === "string" && /^z[a-z0-9]{1,12}$/.test(id) && cleanZoneName(name) === name && validPosition(lat, lon) && validRadius(radius)
      ? [{ id, name: name as string, lat: lat as number, lon: lon as number, radius: radius as number }]
      : [];
  }).slice(0, MAX_ZONES);
}

export function newZoneId(existing: readonly Zone[], seed: number = Date.now()): string {
  for (let n = seed; ; n++) {
    const id = `z${n.toString(36)}`.slice(0, 13);
    if (!existing.some((z) => z.id === id)) return id;
  }
}

/** Distance in metres between two nearby points. */
export function metres(aLat: number, aLon: number, bLat: number, bLon: number) {
  const dLat = (aLat - bLat) * 111_320;
  const dLon = (aLon - bLon) * 111_320 * Math.cos((((aLat + bLat) / 2) * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

export const zoneAt = (lat: number, lon: number, zones: readonly Zone[]): Zone | null =>
  zones.find((z) => metres(lat, lon, z.lat, z.lon) <= z.radius) ?? null;

type Path = { lat: number[]; lon: number[] };

/** The point where the straight line from an inside point to an outside point crosses the zone's edge. */
function edgePoint(zone: Zone, inside: [number, number], outside: [number, number]): [number, number] {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const lat = inside[0] + (outside[0] - inside[0]) * mid;
    const lon = inside[1] + (outside[1] - inside[1]) * mid;
    if (metres(lat, lon, zone.lat, zone.lon) <= zone.radius) lo = mid;
    else hi = mid;
  }
  return [inside[0] + (outside[0] - inside[0]) * hi, inside[1] + (outside[1] - inside[1]) * hi];
}

/**
 * One continuous path with its start and end cut at the edge of any zone it begins or ends in. A path that lies wholly inside zones comes
 * back empty. Points in the middle of the path are never touched, even when the path passes through a zone.
 */
export function trimPath(path: Path, zones: readonly Zone[]): Path {
  const n = path.lat.length;
  if (n === 0 || zones.length === 0) return { lat: [...path.lat], lon: [...path.lon] };
  const zoneOf = (i: number) => zoneAt(path.lat[i], path.lon[i], zones);
  let a = 0;
  while (a < n && zoneOf(a)) a++;
  if (a === n) return { lat: [], lon: [] };
  let b = n - 1;
  while (b > a && zoneOf(b)) b--;
  const lat = path.lat.slice(a, b + 1);
  const lon = path.lon.slice(a, b + 1);
  if (a > 0) {
    const z = zoneOf(a - 1) as Zone;
    const [eLat, eLon] = edgePoint(z, [path.lat[a - 1], path.lon[a - 1]], [path.lat[a], path.lon[a]]);
    lat.unshift(eLat);
    lon.unshift(eLon);
  }
  if (b < n - 1) {
    const z = zoneOf(b + 1) as Zone;
    const [eLat, eLon] = edgePoint(z, [path.lat[b + 1], path.lon[b + 1]], [path.lat[b], path.lon[b]]);
    lat.push(eLat);
    lon.push(eLon);
  }
  return { lat, lon };
}

export type TimedTrack = { t: number[]; lat: number[]; lon: number[] };

/**
 * A track made of several drives (a gap of `splitSeconds` or more starts a new one), each trimmed at its own start and end.
 * Edge points take the time of the sample next to them. Returns only t, lat and lon.
 */
export function trimTrack(track: TimedTrack, zones: readonly Zone[], splitSeconds = 300): TimedTrack {
  if (!zones.length || track.t.length === 0) return { t: [...track.t], lat: [...track.lat], lon: [...track.lon] };
  const out: TimedTrack = { t: [], lat: [], lon: [] };
  let from = 0;
  const flush = (to: number) => {
    const seg = { lat: track.lat.slice(from, to), lon: track.lon.slice(from, to) };
    const trimmed = trimPath(seg, zones);
    if (!trimmed.lat.length) return;
    // Times: keep the samples' own times; an edge point borrows the time of the sample it sits beside.
    let first = 0;
    while (first < seg.lat.length && zoneAt(seg.lat[first], seg.lon[first], zones)) first++;
    let last = seg.lat.length - 1;
    while (last > first && zoneAt(seg.lat[last], seg.lon[last], zones)) last--;
    const times = track.t.slice(from, to);
    out.t.push(...(first > 0 ? [times[first]] : []), ...times.slice(first, last + 1), ...(last < seg.lat.length - 1 ? [times[last]] : []));
    out.lat.push(...trimmed.lat);
    out.lon.push(...trimmed.lon);
  };
  for (let i = 1; i < track.t.length; i++) {
    if (track.t[i] - track.t[i - 1] >= splitSeconds) {
      flush(i);
      from = i;
    }
  }
  flush(track.t.length);
  return out;
}
