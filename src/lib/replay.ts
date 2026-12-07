export type RecordingGap = { from: number; to: number };
export type RecordedTrack = { t: number[]; lon: number[]; lat: number[]; gaps?: RecordingGap[] };

export function sampleIndex(times: number[], seconds: number, after = false) {
  if (!times.length) return -1;
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (times[mid] < seconds) low = mid + 1;
    else high = mid;
  }
  return after || times[low] === seconds ? Math.min(low, times.length - 1) : Math.max(0, low - 1);
}

export function recordingGaps(times: number[]) {
  const cadence = times.flatMap((time, index) => index > 0 && time > times[index - 1] ? [time - times[index - 1]] : []).sort((a, b) => a - b);
  const typical = cadence[Math.floor((cadence.length - 1) / 2)] ?? 0;
  // TeslaMate fixtures include 10- and 30-second sampling. Short irregular intervals are ordinary.
  // The drive summary already treats intervals over a minute as gaps in its time accounting.
  const limit = Math.max(15, Math.min(60, typical * 4));
  return times.flatMap((to, index) => index > 0 && to - times[index - 1] > limit ? [{ from: times[index - 1], to }] : []);
}

export function gapAt(gaps: RecordingGap[], seconds: number) {
  let low = 0;
  let high = gaps.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (gaps[mid].to <= seconds) low = mid + 1;
    else high = mid;
  }
  const gap = gaps[low];
  return gap && gap.from < seconds && seconds < gap.to ? gap : undefined;
}

export function trackPosition(track: RecordedTrack, gaps: RecordingGap[], seconds: number): [number, number] | null {
  const index = sampleIndex(track.t, seconds);
  if (index < 0 || gapAt(gaps, seconds)) return null;
  const [lon, lat] = [track.lon[index], track.lat[index]];
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  const span = track.t[index + 1] - track.t[index];
  if (seconds < track.t[index] || !Number.isFinite(span) || span <= 0 || seconds === track.t[index]) return [lon, lat];
  const nextLon = track.lon[index + 1];
  const nextLat = track.lat[index + 1];
  if (!Number.isFinite(nextLon) || !Number.isFinite(nextLat)) return null;
  const weight = Math.min(1, (seconds - track.t[index]) / span);
  return [lon + (nextLon - lon) * weight, lat + (nextLat - lat) * weight];
}

export function gapBetween(gaps: RecordingGap[], from: number, to: number) {
  return gaps.some((gap) => gap.from < to && gap.to > from);
}

export function routeThumbnail(track: RecordedTrack) {
  const points = track.t.flatMap((time, i) => {
    const [lon, lat] = [track.lon[i], track.lat[i]];
    return Number.isFinite(lon) && Number.isFinite(lat) ? [{ time, x: lon, y: lat }] : [];
  });
  if (points.length < 2) return null;
  const longitudeScale = Math.cos(points[0].y * Math.PI / 180);
  for (const point of points) point.x *= longitudeScale;
  let minX = points[0].x, maxX = minX, minY = points[0].y, maxY = minY;
  for (const point of points) {
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y);
  }
  const scale = Math.min(84 / Math.max(maxX - minX, 0.00001), 48 / Math.max(maxY - minY, 0.00001));
  const stride = Math.max(1, Math.ceil(points.length / 64));
  const small = points.filter((_, i) => i % stride === 0 || i === points.length - 1);
  return small.map((point, index) => {
    const segment = index === 0 || gapBetween(track.gaps ?? [], small[index - 1].time, point.time) ? "M" : "L";
    return `${segment}${(48 + (point.x - (minX + maxX) / 2) * scale).toFixed(1)} ${(30 - (point.y - (minY + maxY) / 2) * scale).toFixed(1)}`;
  }).join(" ");
}
