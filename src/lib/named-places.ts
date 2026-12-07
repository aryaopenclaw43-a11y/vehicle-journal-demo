/**
 * Name this place (Work Order 8, B2 item 30). The car's arrivals are counted on a grid of cells about 75 m across; a cell with five or more
 * arrivals that has no name yet is offered for naming. Names are kept in the Journal's settings (`named_places`), so the shared place finder
 * shows them everywhere places appear. A cell that is dismissed is never offered again (`dismissed_place_prompts`).
 */
export const STOPS_NEEDED = 5;
export const NAMED_RADIUS_M = 75;
export const MAX_NAMED = 30;
/** Grid cell size in degrees: about 78 m north to south and about 70 m east to west at Demo region's latitude. */
export const CELL_LAT = 0.0007;
export const CELL_LON = 0.001;

export type NamedPlace = { id: string; name: string; lat: number; lon: number };

export const validCell = (cell: unknown): cell is string => typeof cell === "string" && /^-?\d{1,6},-?\d{1,6}$/.test(cell);
export const cellKey = (gy: number, gx: number) => `${gy},${gx}`;

/** Named places from a stored settings value, ignoring anything malformed. */
export function parseNamedPlaces(value: unknown): NamedPlace[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { id, name, lat, lon } = item as Record<string, unknown>;
    return typeof id === "string" && typeof name === "string" && name.length > 0 && name.length <= 80 && typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon)
      ? [{ id, name, lat, lon }]
      : [];
  }).slice(0, MAX_NAMED);
}

export function parseDismissed(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(validCell) : [];
}

export type Candidate = { cell: string; stops: number; lat: number; lon: number; last: Date | string | null };

/** Cells that have enough arrivals, are not dismissed and are not already covered by a name, most visited first. */
export function pickCandidates(rows: Candidate[], dismissed: readonly string[], nameAt: (lat: number, lon: number) => string | null): Candidate[] {
  return rows
    .filter((row) => row.stops >= STOPS_NEEDED && !dismissed.includes(row.cell) && nameAt(row.lat, row.lon) == null)
    .sort((a, b) => b.stops - a.stops);
}

export const promptText = (stops: number) => `You've stopped here ${stops} times. Name it?`;
