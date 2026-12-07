/**
 * Trip meters (Work Order 8, B2 item 33): up to six named counters the owner starts and resets, each counting km, kWh, energy cost and
 * Uber earnings since its start. They are kept in the settings table (`trip_meters`), so there is no migration.
 * km and kWh count from the exact moment of the start. Energy cost and earnings are counted by whole days from the start day, as the Money page does.
 */
export const MAX_METERS = 6;
export type TripMeter = { id: string; name: string; start: string };

/** A meter name: one line, 1 to 40 characters. */
export function cleanMeterName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.replace(/\s+/g, " ").trim();
  // biome-ignore lint/suspicious/noControlCharactersInRegex: reject control characters in a typed name
  return text.length >= 1 && text.length <= 40 && !/[\u0000-\u001f\u007f]/.test(text) ? text : null;
}

export function parseMeters(value: unknown): TripMeter[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { id, name, start } = item as Record<string, unknown>;
    const ok = typeof id === "string" && /^m[a-z0-9]{1,12}$/.test(id) && typeof name === "string" && cleanMeterName(name) === name
      && typeof start === "string" && Number.isFinite(Date.parse(start));
    return ok ? [{ id: id as string, name: name as string, start: start as string }] : [];
  }).slice(0, MAX_METERS);
}

/** An id not used by any meter yet. `seed` makes it testable. */
export function newMeterId(existing: readonly TripMeter[], seed: number = Date.now()): string {
  for (let n = seed; ; n++) {
    const id = `m${n.toString(36)}`.slice(0, 13);
    if (!existing.some((m) => m.id === id)) return id;
  }
}

const dayMs = 86_400_000;
const t = (d: string) => Date.parse(`${d}T12:00:00Z`);

/** Entered earnings spread evenly over their days, counted for the days from `from` to `to` inclusive (same rule as the Money page). */
export function earningsSince(entries: readonly { start: string; end: string; amount: number }[], from: string, to: string): number {
  let sum = 0;
  for (const e of entries) {
    const a = e.start > from ? e.start : from;
    const b = e.end < to ? e.end : to;
    if (b < a) continue;
    const span = Math.round((t(e.end) - t(e.start)) / dayMs) + 1;
    sum += (e.amount * (Math.round((t(b) - t(a)) / dayMs) + 1)) / span;
  }
  return sum;
}
