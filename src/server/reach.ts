import "server-only";

import { getAllDrives } from "./drive-data";
import { read } from "./db";
import { getSettings, sNum, sStr } from "./journal-data";
import { carId, snapshot } from "./live";
import { getWinter } from "./winter";

export type ReachPlace = { key: string; label: string; lat: number; lon: number };

const R = 6_371;
const rad = (d: number) => (d * Math.PI) / 180;
const haversine = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const band = (t: number) => Math.floor(t / 5) * 5;

/** Saved places (Home and the school) and the places the car has been to most often. No search, no routing service. */
export async function reachPlaces(): Promise<ReachPlace[]> {
  const s = await getSettings();
  const out: ReachPlace[] = [];
  const hl = sNum(s, "home_lat");
  const ho = sNum(s, "home_lon");
  if (hl != null && ho != null) out.push({ key: "saved:home", label: "Home", lat: hl, lon: ho });
  const sl = sNum(s, "school_lat");
  const so = sNum(s, "school_lon");
  if (sl != null && so != null) out.push({ key: "saved:school", label: sStr(s, "school_name", "School"), lat: sl, lon: so });
  const rows = await read<{ id: number; name: string; lat: number; lon: number; n: number }>(
    `select a.id, coalesce(nullif(a.name, ''), nullif(concat_ws(' ', a.house_number, a.road), ''), a.city) as name,
            a.latitude::float as lat, a.longitude::float as lon, count(*)::int as n
       from drives d join addresses a on a.id = d.end_address_id
      where d.car_id = $1 and d.start_date > now() - interval '90 days' and a.latitude is not null
      group by a.id order by count(*) desc limit 12`,
    [carId],
  );
  for (const r of rows) if (r.name && !out.some((p) => haversine(p, r) < 0.3)) out.push({ key: `addr:${r.id}`, label: r.name, lat: r.lat, lon: r.lon });
  return out;
}

export type ReachAnswer = {
  verdict: "easily" | "yes" | "charge";
  headline: string;
  lines: string[];
  basis: string[];
  estimate: true;
};

/** Estimated arrival battery there and back from the car's position, at today's temperature, from the owner's own Wh/km. */
export async function reachAnswer(key: string): Promise<ReachAnswer | { error: string }> {
  const places = await reachPlaces();
  const to = places.find((p) => p.key === key);
  if (!to) return { error: "That place is not in the list." };
  const live = snapshot().values;
  const [last] = await read<{ lat: number; lon: number; battery_level: number | null }>(
    "select latitude::float as lat, longitude::float as lon, battery_level from positions where car_id = $1 order by date desc limit 1",
    [carId],
  );
  const lat = Number(live.latitude?.value ?? last?.lat);
  const lon = Number(live.longitude?.value ?? last?.lon);
  const battery = Number(live.battery_level?.value ?? last?.battery_level);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(battery)) return { error: "No position or battery reading is saved yet." };
  const from = { lat, lon };

  const [winter, drives] = await Promise.all([getWinter(), getAllDrives()]);
  const usable = winter.usableKwh;
  if (!usable) return { error: "Not enough charging history yet to know the battery's size." };

  // Distance: the owner's own past drive from about here to this place, else straight line times 1.3.
  const past = await read<{ km: number }>(
    `select d.distance::float as km
       from drives d
       join positions sp on sp.id = d.start_position_id
       join addresses a on a.id = d.end_address_id
      where d.car_id = $1 and d.distance > 0.3
        and abs(a.latitude - $2) < 0.004 and abs(a.longitude - $3) < 0.006
        and abs(sp.latitude - $4) < 0.01 and abs(sp.longitude - $5) < 0.015`,
    [carId, to.lat, to.lon, lat, lon],
  ).catch(() => []);
  const pastKm = median(past.map((p) => p.km));
  const line = haversine(from, to);
  const km = pastKm ?? line * 1.3;

  // Wh/km at today's temperature from the owner's own drives, else the all-weather median.
  const temp = winter.now?.temp ?? null;
  const ok = drives.filter((d) => d.whKm != null && d.km >= 3);
  const sameBand = temp == null ? [] : ok.filter((d) => d.temp != null && band(d.temp) === band(temp)).map((d) => d.whKm as number);
  const whKm = sameBand.length >= 5 ? (median(sameBand) as number) : median(ok.map((d) => d.whKm as number));
  if (whKm == null) return { error: "No drives with energy figures yet." };
  const perKmPct = (whKm / 1000 / usable) * 100;
  const there = battery - km * perKmPct;
  const back = battery - 2 * km * perKmPct;
  const verdict = back >= 30 ? "easily" : back >= 10 ? "yes" : "charge";
  const headline = verdict === "easily" ? "Easily" : verdict === "yes" ? `Yes, arriving back with about ${Math.round(back)}%` : "Charge first";
  return {
    verdict, headline, estimate: true,
    lines: [
      `There: about ${Math.max(0, Math.round(there))}% on arrival. There and back: about ${Math.max(0, Math.round(back))}%.`,
      verdict === "charge" ? "Going there and back without charging would leave less than 10%." : verdict === "yes" ? "Back home with a modest margin. Charging on the way would add room." : "Plenty of margin for the round trip.",
    ],
    basis: [
      `Distance ${km.toFixed(1)} km one way: ${pastKm != null ? `your own past drive from about here to there (${past.length} ${past.length === 1 ? "time" : "times"})` : `straight line ${line.toFixed(1)} km times 1.3, because no earlier drive from here exists`}.`,
      `Energy ${Math.round(whKm)} Wh/km: ${sameBand.length >= 5 ? `your median at ${band(temp as number)} to ${band(temp as number) + 5} °C (${sameBand.length} drives)` : "your median over all weather, because fewer than five drives match today's temperature"}.`,
      `Battery now ${Math.round(battery)}% of about ${usable.toFixed(0)} kWh. No routing service, traffic or chargers are used.`,
    ],
  };
}
