import "server-only";

import { getAllDrives, getDriveDetail, localDay } from "./drive-data";
import { today } from "./journal-data";

/**
 * Pit Wall data (work order 7, M1): the last drive for Replay, today's time on the road and efficiency against the usual for the
 * same temperature, and the repeated routes ("sectors"). Existing drives only; nothing is invented or written.
 */
export type Replay = {
  date: string;
  from: string | null;
  to: string | null;
  km: number;
  t: number[];
  speed: (number | null)[];
  power: (number | null)[];
  battery: (number | null)[];
  lat: number[];
  lon: number[];
};
export type Trail = { date: string; today: boolean; lat: number[]; lon: number[] };
export type Sector = { from: string; to: string; n: number; lastDay: string; lastMin: number; bestMin: number; avgMin: number };
export type PitWallData = {
  replay: Replay | null;
  /** Today's latest drive if there is one, else the latest drive, for the track map. */
  trail: Trail | null;
  todayMinutes: number;
  todayWhKm: number | null;
  usualWhKm: number | null;
  sectors: Sector[];
};

const band = (t: number) => Math.floor(t / 5) * 5;

export async function getPitWallData(): Promise<PitWallData> {
  const drives = await getAllDrives().catch(() => []);
  const day = today();
  const todays = drives.filter((d) => localDay(d.start) === day);
  const todayMinutes = Math.round(todays.reduce((s, d) => s + d.minutes, 0));
  const withE = todays.filter((d) => d.whKm != null && d.km > 0);
  const km = withE.reduce((s, d) => s + d.km, 0);
  const todayWhKm = km > 0 ? withE.reduce((s, d) => s + (d.whKm as number) * d.km, 0) / km : null;

  let usualWhKm: number | null = null;
  const temps = todays.map((d) => d.temp).filter((t): t is number => t != null);
  if (temps.length) {
    const b = band(temps.reduce((a, c) => a + c, 0) / temps.length);
    const peers = drives.filter((d) => localDay(d.start) !== day && d.whKm != null && d.temp != null && band(d.temp) === b && d.km > 0);
    const pk = peers.reduce((s, d) => s + d.km, 0);
    if (peers.length >= 3 && pk > 0) usualWhKm = peers.reduce((s, d) => s + (d.whKm as number) * d.km, 0) / pk;
  }

  const routes = new Map<string, typeof drives>();
  for (const d of drives) {
    if (!d.from || !d.to || d.from === d.to || d.minutes <= 0) continue;
    const k = `${d.from}\u0000${d.to}`;
    routes.set(k, [...(routes.get(k) ?? []), d]);
  }
  const sectors: Sector[] = [...routes.values()]
    .filter((r) => r.length >= 3)
    .map((r) => {
      const last = r.reduce((a, c) => (c.start > a.start ? c : a));
      const mins = r.map((d) => d.minutes);
      return { from: r[0].from as string, to: r[0].to as string, n: r.length, lastDay: localDay(last.start), lastMin: last.minutes, bestMin: Math.min(...mins), avgMin: mins.reduce((a, c) => a + c, 0) / mins.length };
    })
    .sort((a, b) => (a.lastDay < b.lastDay ? 1 : a.lastDay > b.lastDay ? -1 : b.n - a.n))
    .slice(0, 5);

  let replay: Replay | null = null;
  const last = drives.find((d) => d.km >= 1) ?? null; // skip trivial moves
  if (last) {
    const detail = await getDriveDetail(last.id).catch(() => null);
    if (detail && detail.series.t.length > 5) {
      const s = detail.series;
      replay = { date: localDay(last.start), from: last.from, to: last.to, km: last.km, t: s.t, speed: s.speed, power: s.power, battery: s.battery, lat: s.lat, lon: s.lon };
    }
  }
  let trail: Trail | null = null;
  const tdrive = todays.find((d) => d.km > 0.2);
  if (tdrive) {
    const d = await getDriveDetail(tdrive.id).catch(() => null);
    if (d && d.series.lat.length > 3) trail = { date: day, today: true, lat: d.series.lat, lon: d.series.lon };
  }
  if (!trail && replay) trail = { date: replay.date, today: false, lat: replay.lat, lon: replay.lon };
  return { replay, trail, todayMinutes, todayWhKm, usualWhKm, sectors };
}
