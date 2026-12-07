import "server-only";

import { getPlacesVisited } from "./drive-data";
import { getSettings, sStr } from "./journal-data";

/** Names the demo display layer should rename: Home, the school or work place, then the most visited destinations. */
export async function placeNamesForDemo(): Promise<string[]> {
  const s = await getSettings();
  const names = ["Home", sStr(s, "school_name", "School")];
  const visited = await getPlacesVisited().catch(() => []);
  for (const p of visited.slice(0, 25)) names.push(p.place);
  return [...new Set(names.filter(Boolean))];
}
