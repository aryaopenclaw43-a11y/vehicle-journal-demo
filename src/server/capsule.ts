import "server-only";

import { getHomeMoney } from "./money";

let cached: { at: number; value: number | null } | null = null;

/**
 * Dollars of gas saved per km driven, from the totals the Money page already works out (gas saved over km driven since the
 * goal started). Kept for ten minutes so the app shell does not ask the database on every navigation. Null when unknown.
 */
export async function savingPerKm(): Promise<number | null> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.value;
  const value = await getHomeMoney()
    .then((m) => (m.contributions.km > 0 && m.contributions.gasSaved > 0 ? m.contributions.gasSaved / m.contributions.km : null))
    .catch(() => null);
  cached = { at: Date.now(), value };
  return value;
}
