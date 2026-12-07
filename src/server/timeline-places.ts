import "server-only";

import { getChargerSpots } from "./charging-extra";
import { read } from "./db";
import { getAllDrives, getHeat, getPlacesVisited, localDay } from "./drive-data";
import { chargeCost, getCharges, getCostBook, getPrices } from "./journal-data";
import { carId } from "./live";
import { mindHref, placeId } from "./vault/files";

export async function getTimelinePlaces() {
  const [summary, drives, positions, charges, prices, costs] = await Promise.all([
    getPlacesVisited(),
    getAllDrives(),
    read<{ id: number; lat: number; lon: number }>(
      "select d.id,p.latitude::float as lat,p.longitude::float as lon from drives d join positions p on p.id=d.end_position_id where d.car_id=$1 and d.end_date is not null and d.distance>=0.2 and p.latitude is not null and p.longitude is not null",
      [carId],
    ),
    getCharges(),
    getPrices(),
    getCostBook(),
  ]);
  const coords = new Map(positions.map((p) => [p.id, p]));
  const label = (s: string | null) => s?.split(",")[0]?.trim() ?? "";
  const top = Math.max(1, summary[0]?.visits ?? 1);
  return summary.flatMap((s) => {
    if (s.place === "Unknown place") return [];
    const arrivals = drives.filter((d) => label(d.to) === s.place);
    const departure = drives.filter((d) => label(d.from) === s.place);
    const spot = arrivals.map((d) => coords.get(d.id)).find(Boolean);
    if (!spot) return [];
    const charging = charges.filter((c) => (c.atHome ? s.place === "Home" : label(c.place) === s.place));
    const parked = arrivals.reduce((hours, arrival) => {
      const index = drives.indexOf(arrival);
      const next = drives[index - 1];
      if (!next || label(next.from) !== s.place) return hours;
      const delta = (+next.start - +arrival.end) / 3600000;
      return hours + (delta > 0 && delta < 168 ? delta : 0);
    }, 0);
    return [
      {
        lat: spot.lat,
        lon: spot.lon,
        name: s.place,
        size: Math.sqrt(s.visits / top),
        visits: s.visits,
        parked,
        energy: charging.reduce((sum, c) => sum + c.added, 0),
        cost: charging.reduce((sum, c) => sum + chargeCost(c, prices, costs).cost, 0),
        pickups: departure.filter((d) => d.tag === "uber").length,
        dropoffs: arrivals.filter((d) => d.tag === "uber").length,
        recent: arrivals.slice(0, 5).map((d) => ({ day: localDay(d.start), id: d.id })),
        note: mindHref(placeId(s.place)),
      },
    ];
  });
}

export async function timelineLayer(layer: string) {
  if (layer === "places") return getTimelinePlaces();
  if (layer === "heat") return getHeat(null, null);
  if (layer === "charging")
    return (await getChargerSpots()).map((s) => ({
      lon: s.lon,
      lat: s.lat,
      title: s.place,
      size: Math.min(1, Math.sqrt(s.sessions) / 5),
      lines: [
        `${s.sessions} sessions`,
        `${s.kwh.toFixed(1)} kWh recorded`,
        ...(s.avgCostPerKwh != null ? [`$${(s.kwh * s.avgCostPerKwh).toFixed(2)}`] : []),
      ],
    }));
  return null;
}
