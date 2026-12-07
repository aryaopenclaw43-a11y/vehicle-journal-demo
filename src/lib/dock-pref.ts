import { useSyncExternalStore } from "react";

/** The right-edge dock is on by default; Touches can hide it in this browser. */
const KEY = "journal.dock-off";
const EVENT = "journal-dock";

const read = () => {
  try {
    return localStorage.getItem(KEY) !== "1";
  } catch {
    return true;
  }
};
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
export const useDockOn = () => useSyncExternalStore(subscribe, read, () => true);
export function setDockOn(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "1");
  } catch { /* The dock simply stays as it was. */ }
  window.dispatchEvent(new Event(EVENT));
}
