import "server-only";

import { parseNamedPlaces } from "@/lib/named-places";
import { type Zone, parseZones } from "@/lib/privacy-zones";

import { read } from "./db";
import { getSettings, sNum, sStr } from "./journal-data";
import { carId } from "./live";

export async function getZones(): Promise<Zone[]> {
  return parseZones((await getSettings()).privacy_zones);
}

export type ZoneSource = { id: string; label: string };

/** Places a zone can be centred on: Home, School, places the owner named, and where the car was last recorded. */
export async function zoneSources(): Promise<ZoneSource[]> {
  const s = await getSettings();
  const out: ZoneSource[] = [];
  if (sNum(s, "home_lat") != null && sNum(s, "home_lon") != null) out.push({ id: "home", label: "Home" });
  if (sNum(s, "school_lat") != null && sNum(s, "school_lon") != null) out.push({ id: "school", label: sStr(s, "school_name", "School") });
  for (const p of parseNamedPlaces(s.named_places)) out.push({ id: `named:${p.id}`, label: p.name });
  out.push({ id: "car", label: "Where the car was last recorded" }, { id: "manual", label: "Enter coordinates" });
  return out;
}

/** The centre for a source, worked out on the server. Null when it cannot be found. */
export async function resolveSource(id: string): Promise<{ lat: number; lon: number } | null> {
  const s = await getSettings();
  if (id === "home" || id === "school") {
    const lat = sNum(s, `${id}_lat`);
    const lon = sNum(s, `${id}_lon`);
    return lat != null && lon != null ? { lat, lon } : null;
  }
  if (id.startsWith("named:")) {
    const place = parseNamedPlaces(s.named_places).find((p) => p.id === id.slice(6));
    return place ? { lat: place.lat, lon: place.lon } : null;
  }
  if (id === "car") {
    const [row] = await read<{ lat: number; lon: number }>(
      "select latitude::float as lat, longitude::float as lon from positions where car_id = $1 and latitude is not null and longitude is not null order by date desc limit 1", [carId],
    );
    return row ?? null;
  }
  return null;
}
