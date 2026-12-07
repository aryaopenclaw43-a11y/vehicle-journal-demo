import "server-only";

import { NAMED_RADIUS_M, parseNamedPlaces } from "@/lib/named-places";

import { type Settings, sNum, sStr } from "./journal-data";

function meters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(a));
}

export function placeFinder(s: Settings) {
  const radius = sNum(s, "place_radius_m", 300) ?? 300;
  const places = [
    { name: "Home", lat: sNum(s, "home_lat"), lon: sNum(s, "home_lon") },
    { name: sStr(s, "school_name", "School"), lat: sNum(s, "school_lat"), lon: sNum(s, "school_lon") },
  ].filter((p): p is { name: string; lat: number; lon: number } => p.lat != null && p.lon != null);
  // Places the owner named from Name this place; each has its own tighter radius.
  const named = parseNamedPlaces(s.named_places);
  return (lat: number | null, lon: number | null) => {
    if (lat == null || lon == null) return null;
    return places.find((p) => meters(lat, lon, p.lat, p.lon) <= radius)?.name ?? named.find((p) => meters(lat, lon, p.lat, p.lon) <= NAMED_RADIUS_M)?.name ?? null;
  };
}
