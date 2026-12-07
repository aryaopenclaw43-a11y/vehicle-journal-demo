"use client";

import { useSyncExternalStore } from "react";

// "3D rooms: Auto / High / Low / Off" (work order 9, A2 and F1). Kept per browser in localStorage like the other display preferences, with the same change event, so
// switching it in Settings reaches an open page. Auto uses the lower pixel density on a phone or any touch-first screen and the normal one on a laptop.
export type ThreeQuality = "auto" | "high" | "low" | "off";
const KEY = "three-quality";
const EVENT = "display-pref";

export function readThreeQuality(): ThreeQuality {
  try {
    const v = localStorage.getItem(KEY);
    return v === "high" || v === "low" || v === "off" ? v : "auto";
  } catch {
    return "auto";
  }
}

export function writeThreeQuality(q: ThreeQuality) {
  try {
    localStorage.setItem(KEY, q);
  } catch { /* The current page remains usable without a saved quality setting. */ }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export const useThreeQuality = () => useSyncExternalStore(subscribe, readThreeQuality, () => "auto" as ThreeQuality);

const phoneLike = () => typeof window !== "undefined" && (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768);

/** True when the owner chose Low: the 3D rooms then also drop edge smoothing, the sharpest reflections and the extra scenery (see walk-canvas.tsx). */
export const threeLow = () => typeof window !== "undefined" && readThreeQuality() === "low";

/** The pixel density range the 3D canvases ask for. Low is 0.8 (a touch soft, about a third fewer pixels than 1), High is up to 1.75, Auto is 1 on a phone and up to 1.5 elsewhere. */
export function threeDpr(): number | [number, number] {
  const q = readThreeQuality();
  if (q === "low") return 0.8;
  if (q === "high") return [1, 1.75];
  return phoneLike() ? 1 : [1, 1.5];
}

/** True when a 3D room may open: not switched off in Settings, and the browser can make a WebGL context. */
export function threeAllowed(): boolean {
  if (readThreeQuality() === "off") return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
