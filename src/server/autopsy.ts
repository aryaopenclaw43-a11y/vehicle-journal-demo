import "server-only";

import { getAllDrives } from "./drive-data";

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const band = (t: number) => Math.floor(t / 5) * 5;
const MIN = 5;

export type Autopsy = {
  /** The drive's Wh/km and the median of all other comparable drives. */
  whKm: number;
  usual: number;
  pct: number;
  n: number;
  parts: { key: string; label: string; wh: number; pct: number; basis: string }[];
  rest: { wh: number; pct: number };
};

/**
 * "Why this drive used more (or less) than usual". Each factor is the owner's own median for drives like this one
 * (same 5 degree band, similar average speed, short or long) against the median of all drives. The factors are shares of
 * the difference, scaled so they never add up to more than the difference. An estimate: factors overlap, and climate use
 * is not recorded per drive, so it sits inside "everything else". Null below five comparable drives.
 */
export async function getAutopsy(id: number): Promise<Autopsy | null> {
  const all = await getAllDrives();
  const me = all.find((d) => d.id === id);
  if (!me || me.whKm == null || me.temp == null || me.km < 3) return null;
  const others = all.filter((d) => d.id !== id && d.whKm != null && d.temp != null && d.km >= 3 && (d.whKm as number) >= 60 && (d.whKm as number) <= 450);
  if (others.length < MIN) return null;
  const usual = median(others.map((d) => d.whKm as number)) as number;
  const speed = (d: { km: number; minutes: number }) => (d.minutes > 0 ? d.km / (d.minutes / 60) : null);
  const mySpeed = speed(me);

  const factors: { key: string; label: string; ratio: number; basis: string }[] = [];
  const cold = others.filter((d) => band(d.temp as number) === band(me.temp as number)).map((d) => d.whKm as number);
  if (cold.length >= MIN) factors.push({ key: "cold", label: "Temperature", ratio: (median(cold) as number) / usual, basis: `${cold.length} drives between ${band(me.temp)} and ${band(me.temp) + 5} °C` });
  if (mySpeed != null) {
    const peers = others.filter((d) => { const s = speed(d); return s != null && Math.abs(s - mySpeed) <= 10; }).map((d) => d.whKm as number);
    if (peers.length >= MIN) factors.push({ key: "speed", label: "Speed", ratio: (median(peers) as number) / usual, basis: `${peers.length} drives averaging ${Math.round(mySpeed)} ± 10 km/h` });
  }
  const shortRun = me.km < 8;
  const lengthPeers = others.filter((d) => (d.km < 8) === shortRun).map((d) => d.whKm as number);
  if (lengthPeers.length >= MIN) factors.push({ key: "length", label: shortRun ? "Short trip (cold car)" : "Long trip", ratio: (median(lengthPeers) as number) / usual, basis: `${lengthPeers.length} ${shortRun ? "short (under 8 km)" : "longer"} drives` });

  const excess = me.whKm - usual;
  const dir = excess >= 0 ? 1 : -1;
  const L = Math.log(me.whKm / usual);
  const raw = factors.map((f) => ({ ...f, l: Math.max(0, dir * Math.log(f.ratio)) }));
  const sum = raw.reduce((s, f) => s + f.l, 0);
  const scale = sum > Math.abs(L) && sum > 0 ? Math.abs(L) / sum : 1;
  const parts = raw
    .filter((f) => f.l > 0.005)
    .map((f) => {
      const wh = Math.abs(excess) * ((f.l * scale) / Math.max(Math.abs(L), 1e-9));
      return { key: f.key, label: f.label, wh, pct: (wh / usual) * 100, basis: f.basis };
    });
  const explained = parts.reduce((s, p) => s + p.wh, 0);
  const restWh = Math.max(0, Math.abs(excess) - explained);
  return { whKm: me.whKm, usual, pct: (excess / usual) * 100, n: others.length, parts, rest: { wh: restWh, pct: (restWh / usual) * 100 } };
}
