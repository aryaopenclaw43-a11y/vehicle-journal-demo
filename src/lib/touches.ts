"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Touches (work order 8, K) and Simple mode (J1, item 122): small optional extras and hidden views, remembered only in this browser.
 * One JSON value per key; every change is announced so open pages update at once.
 */
const EVENT = "journal-touches";
export const TOUCH_KEY = "journal.touches";
export const HIDDEN_VIEWS_KEY = "journal.hiddenViews";

export type TouchDef = { id: string; label: string; line: string };
export const TOUCHES: TouchDef[] = [
  {
    id: "battery-gem",
    label: "Battery gem",
    line: "Show a small cut gem beside the battery health estimate. Its still facets are visible with motion off.",
  },
  {
    id: "snow-ledges",
    label: "Snow on card ledges",
    line: "When the local forecast calls for snow, show a still dusting on card edges. Brush it off for this visit.",
  },
  {
    id: "frost-cards",
    label: "Frost on cards",
    line: "Show still frosted corners when the car reports an outside temperature below −20 °C.",
  },
  {
    id: "picture-weather",
    label: "Weather on pictures",
    line: "Add still rain, snow, frost and daylight effects to the Cabin and Garage illustrations.",
  },
  {
    id: "security-cam",
    label: "Security cam",
    line: "Give the car artwork a black-and-white camera look while the car is asleep. The clock holds still with motion off.",
  },
  {
    id: "own-title-bar",
    label: "Own title bar",
    line: "Show feed status and Rewind in the title bar of the installed desktop app when your browser enables Window Controls Overlay.",
  },
  {
    id: "seasonal-tab-icon",
    label: "Seasonal tab icon",
    line: "Add a Demo region seasonal mark to the browser tab. The installed app keeps its standard icon.",
  },
  {
    id: "horizon",
    label: "Horizon line",
    line: "A thin line at the top of every page shows where the day is between sunrise and sunset, with a small sun or moon on it.",
  },
  {
    id: "titlecards",
    label: "Title cards",
    line: "The first time you open each area in a visit, its name appears for a second in the serif over black, like a film title. Any tap or key skips it. Off with motion off.",
  },
  {
    id: "vault",
    label: "Vault door",
    line: "Turning Privacy on closes a safe door over the screen (half a second); turning it off opens it. Off with motion off.",
  },
  {
    id: "neon-sign",
    label: "Neon shift sign",
    line: "While a shift is running, a small neon ON SHIFT sign glows in the top bar and on the shift screen, with one soft flicker at the start. It just glows with motion off.",
  },
  {
    id: "paid-stamps",
    label: "Paid stamps",
    line: "Each finished loan payment in the scheduled payments list is stamped PAID in red ink, slightly rotated. A still effect.",
  },
  {
    id: "ticker-tape",
    label: "Ticker-tape receipts",
    line: "The receipt shown after saving an entry prints out as a strip of paper from the top. Same words and Undo as before. A still strip with motion off.",
  },
  {
    id: "panorama",
    label: "Panorama strip",
    line: "A thin band under the top bar with battery, range, outside temperature, days to the next payment and shift time, from the last saved readings. Hidden with Privacy on.",
  },
  {
    id: "season-cards",
    label: "Season arrival cards",
    line: "Once per season, a full-screen card on the first recorded day the average drive temperature crossed that season's mark. One tap closes it. Hidden with Privacy on.",
  },
  {
    id: "pen-plotter",
    label: "Pen-plotter charts",
    line: "Chart lines draw themselves once when a page opens, as if by a pen. Charts stay readable and unchanged with motion off.",
  },
  {
    id: "refraction",
    label: "True refraction glass",
    line: "Glass surfaces bend the picture behind them like curved glass. Chrome and Edge on a computer only; it stays off on phones, with reduced motion and when the page is slow.",
  },
  {
    id: "dry-spot",
    label: "Dry spot",
    line: "On rainy days, with a mouse, the faint raindrops in the background part around the pointer.",
  },
  {
    id: "wiper-sweep",
    label: "Wiper sweep",
    line: "On rainy days, changing pages is a single wiper sweep across the screen (about half a second). Off with motion off.",
  },
  {
    id: "smoke-wipes",
    label: "Smoke wipes",
    line: "Changing pages is a drift of smoke from left to right (about half a second). On rainy days the wiper sweep is used instead if it is on. Off with motion off.",
  },
  {
    id: "ambilight",
    label: "Ambilight edges",
    line: "A soft warm glow around the edges of the screen, like a TV with backlighting. A still effect.",
  },
];

type Stored = { on: string[]; until: number };
const EMPTY: Stored = { on: [], until: 0 };

function sub(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function raw(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function put(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* The page remains usable without a saved touch preference. */
  }
  window.dispatchEvent(new Event(EVENT));
}
function parse<T>(s: string, fallback: T): T {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}

const useRaw = (key: string) =>
  useSyncExternalStore(
    sub,
    () => raw(key),
    () => "",
  );

function touchSnapshot() {
  const value = raw(TOUCH_KEY);
  const saved = parse<Stored>(value, EMPTY);
  return saved.until && saved.until <= Date.now() ? JSON.stringify({ on: saved.on, until: 0 }) : value;
}

function subscribeTouches(callback: () => void) {
  let timer: number | undefined;
  const update = () => {
    window.clearTimeout(timer);
    const { until } = parse<Stored>(touchSnapshot(), EMPTY);
    if (until) timer = window.setTimeout(update, Math.min(Math.max(1, until - Date.now()), 2_147_483_647));
    callback();
  };
  const stop = sub(update);
  update();
  return () => {
    window.clearTimeout(timer);
    stop();
  };
}

/** Which touches are on now (all of them during a "Try all for ten minutes", which ends by itself). */
export function useTouches(): { on: Set<string>; tryUntil: number } {
  const r = useSyncExternalStore(subscribeTouches, touchSnapshot, () => "");
  return useMemo(() => {
    const s = parse<Stored>(r, EMPTY);
    const trying = s.until > Date.now();
    return { on: new Set(trying ? TOUCHES.map((t) => t.id) : s.on), tryUntil: trying ? s.until : 0 };
  }, [r]);
}
export function setTouch(id: string, on: boolean) {
  const s = parse<Stored>(raw(TOUCH_KEY), EMPTY);
  const set = new Set(s.on);
  if (on) set.add(id);
  else set.delete(id);
  put(TOUCH_KEY, { on: [...set], until: s.until });
}
export function tryAllTouches(minutes: number | null) {
  const s = parse<Stored>(raw(TOUCH_KEY), EMPTY);
  put(TOUCH_KEY, { on: s.on, until: minutes ? Date.now() + minutes * 60_000 : 0 });
}

/** Views the owner hid (Simple mode, or one at a time). Map and Board can never be hidden. */
export function useHiddenViews(): string[] {
  const r = useRaw(HIDDEN_VIEWS_KEY);
  return useMemo(() => parse<string[]>(r, []).filter((x) => x !== "map" && x !== "board"), [r]);
}
export function setHiddenViews(names: string[]) {
  put(HIDDEN_VIEWS_KEY, names);
}

/** The same answer as `useTouches`, for code that is not a component (a toast, an event handler). */
export function touchIsOn(id: string): boolean {
  const s = parse<Stored>(raw(TOUCH_KEY), EMPTY);
  return s.until > Date.now() || s.on.includes(id);
}
