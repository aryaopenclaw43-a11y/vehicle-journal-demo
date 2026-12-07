import { useSyncExternalStore } from "react";

/**
 * Freshness dots (Work Order 8, A1 item 5): green when a card's newest source is from the last 15 minutes,
 * amber up to a day, grey older. On by default; Touches can turn them off in this browser.
 */
export type Freshness = { tier: "fresh" | "recent" | "old"; label: string };

export function freshness(asOf: string | number | Date, now: number = Date.now()): Freshness | null {
  const t = new Date(asOf).getTime();
  if (!Number.isFinite(t)) return null;
  const age = Math.max(0, now - t);
  const minutes = Math.floor(age / 60_000);
  const label =
    minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} d ago`;
  const tier = age <= 15 * 60_000 ? "fresh" : age <= 86_400_000 ? "recent" : "old";
  return { tier, label };
}

const KEY = "journal.freshness-off";
const EVENT = "journal-freshness";

function read() {
  try {
    return localStorage.getItem(KEY) !== "1";
  } catch {
    return true;
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
export const useFreshnessOn = () => useSyncExternalStore(subscribe, read, () => true);
export function setFreshnessOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "1");
  } catch { /* The dots simply stay as they were. */ }
  window.dispatchEvent(new Event(EVENT));
}
