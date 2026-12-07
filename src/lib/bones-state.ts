import { useSyncExternalStore } from "react";

/** True while "Show the bones" is on (B held): `ShowTheBones` sets `data-bones` on the root element. */
function subscribe(cb: () => void) {
  const observer = new MutationObserver(cb);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-bones"] });
  return () => observer.disconnect();
}
export const useBonesOn = () => useSyncExternalStore(subscribe, () => document.documentElement.dataset.bones === "on", () => false);
