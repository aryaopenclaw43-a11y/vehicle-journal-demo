/** Rules for Data doctor (Work Order 8, B1 item 25). Pure, so they are unit tested. */

/** A position that is at least this far from the one before it, and implies at least this speed, is a GPS jump. */
export const JUMP_MIN_METRES = 100;
export const JUMP_KMH = 250;

export const impliedSpeedKmh = (metres: number, seconds: number) => (seconds > 0 ? (metres / seconds) * 3.6 : Number.POSITIVE_INFINITY);
export const isGpsJump = (metres: number, seconds: number) => metres >= JUMP_MIN_METRES && impliedSpeedKmh(metres, seconds) >= JUMP_KMH;

/** Equirectangular distance in metres: good to a fraction of a percent over the short distances compared here. */
export function metresBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dLat = (a.lat - b.lat) * 111_320;
  const dLon = (a.lon - b.lon) * 111_320 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

/** A place name from a text box: single line, trimmed, 1 to 80 characters. Null when it is not usable. */
export function cleanPlaceName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.replace(/\s+/g, " ").trim();
  // biome-ignore lint/suspicious/noControlCharactersInRegex: reject control characters in a typed name
  if (text.length < 1 || text.length > 80 || /[\u0000-\u001f\u007f]/.test(text)) return null;
  return text;
}

export type EnergyCheck = { kwh: number | null; startPct: number | null; endPct: number | null };

/** Why a charging session's energy cannot be right, or null when it looks fine. Same limits as the nightly audit. */
export function energyProblem({ kwh, startPct, endPct }: EnergyCheck): string | null {
  if (kwh == null) return "No energy was recorded.";
  if (kwh < 0) return "The energy is negative.";
  if (kwh > 120) return `${kwh.toFixed(0)} kWh is more than this battery can take in one session.`;
  if (kwh > 0 && startPct != null && endPct != null && endPct - startPct >= 10) {
    const per100 = kwh / ((endPct - startPct) / 100);
    if (per100 < 35 || per100 > 90) return `${kwh.toFixed(1)} kWh for ${endPct - startPct}% of the battery implies a ${per100.toFixed(0)} kWh pack.`;
  }
  return null;
}
