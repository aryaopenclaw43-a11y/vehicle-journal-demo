/** How much each assumption matters (Work Order 8, A1 item 6): the change in a figure if the assumption moved by 10%. */
export const SHIFT = 0.1;

export type Effect = { figureId: string; label: string; unit: string; low: number; high: number };

/** A figure that is proportional to the assumption: +10% on the assumption is +10% on the figure. */
export function proportional(base: number | null, figureId: string, label: string, unit: string): Effect | null {
  if (base == null || !Number.isFinite(base)) return null;
  const d = Math.abs(base) * SHIFT;
  return { figureId, label, unit, low: -d, high: d };
}

/** A figure that is a fixed amount divided by the assumption (for example health = latest range ÷ baseline). Returns the change when the assumption rises (low) and falls (high) by 10%. */
export function inverse(base: number | null, figureId: string, label: string, unit: string): Effect | null {
  if (base == null || !Number.isFinite(base)) return null;
  return { figureId, label, unit, low: base / (1 + SHIFT) - base, high: base / (1 - SHIFT) - base };
}
