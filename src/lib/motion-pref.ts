"use client";

import { useSyncExternalStore } from "react";

// Two per-browser display preferences, kept in localStorage (no database change):
//  - "Background motion" off turns the ambient drift, pointer light and car tilt off.
//  - "Hide amounts" replaces every dollar value with dots, for showing the dashboard to someone else.
const MOTION_KEY = "motion-off";
const HIDE_KEY = "hide-amounts";
const PRIVACY_KEY = "privacy-mode";
const PRIVACY_KEEP_KEY = "privacy-keep-off";
const OFFLINE_TELEMETRY_KEY = "offline-telemetry";
const DEMO_KEY = "demo-mode";
const SOUND_KEY = "sound-on";
const LIQUID_KEY = "gauge-liquid";
const GARAGE_FULL_KEY = "garage-full";
const TILT_KEY = "tilt-on";
const TILT_ASKED_KEY = "tilt-asked";
const EVENT = "display-pref";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function read(key: string) {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}
function write(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? "1" : "0");
  } catch { /* Private browsing can make storage or cookies unavailable. */ }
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

export const writeSound = (on: boolean) => write(SOUND_KEY, on);
export const useSound = () => useSyncExternalStore(subscribe, () => read(SOUND_KEY), () => false);
export const readMotionOff = () => read(MOTION_KEY);
export const writeMotionOff = (on: boolean) => write(MOTION_KEY, on);
export const writeHideAmounts = (on: boolean) => write(HIDE_KEY, on);
export const readHideAmounts = () => read(HIDE_KEY);

export const useMotionOff = () =>
  useSyncExternalStore(subscribe, () => read(MOTION_KEY), () => false);
export const useHideAmounts = () => useSyncExternalStore(subscribe, readHideAmounts, () => false);

/** True when animation should run: not turned off in Settings and not reduced by the device. */
export function motionAllowed() {
  if (typeof window === "undefined") return false;
  if (read(MOTION_KEY)) return false;
  return !window.matchMedia(REDUCED_MOTION).matches;
}

function subscribeMotion(cb: () => void) {
  const unsubscribe = subscribe(cb);
  const system = window.matchMedia(REDUCED_MOTION);
  system.addEventListener("change", cb);
  return () => {
    unsubscribe();
    system.removeEventListener("change", cb);
  };
}

export const useMotionAllowed = () => useSyncExternalStore(subscribeMotion, motionAllowed, () => false);

/** Privacy mode: amounts, addresses and maps are hidden. "Keep after reload" (on by default) can be switched off. */
export const writePrivacy = (on: boolean) => write(PRIVACY_KEY, on);
export const usePrivacy = () => useSyncExternalStore(subscribe, () => read(PRIVACY_KEY), () => false);
export const readOfflineTelemetry = () => read(OFFLINE_TELEMETRY_KEY) && !read(PRIVACY_KEY) && !read(DEMO_KEY);
export const useOfflineTelemetry = () => useSyncExternalStore(subscribe, () => read(OFFLINE_TELEMETRY_KEY), () => false);
export const writeOfflineTelemetry = (on: boolean) => write(OFFLINE_TELEMETRY_KEY, on);
export const writePrivacyReset = (resetOnReload: boolean) => write(PRIVACY_KEEP_KEY, resetOnReload);
export const usePrivacyReset = () => useSyncExternalStore(subscribe, () => read(PRIVACY_KEEP_KEY), () => false);
export const readPrivacyReset = () => read(PRIVACY_KEEP_KEY);

/** G4 (14): the battery gauge as a glass capsule of liquid instead of the ring. */
export const writeLiquid = (on: boolean) => write(LIQUID_KEY, on);
/** "Always show the full garage" (the Garage grows with payoff by default). */
export const writeGarageFull = (on: boolean) => write(GARAGE_FULL_KEY, on);
export const useGarageFull = () => useSyncExternalStore(subscribe, () => read(GARAGE_FULL_KEY), () => false);
export const useLiquid = () => useSyncExternalStore(subscribe, () => read(LIQUID_KEY), () => false);

/** G4 (16): tilt the phone to shift the stage layers a few pixels. The answer to the one-time question is remembered. */
export const writeTilt = (on: boolean) => {
  write(TILT_ASKED_KEY, true);
  write(TILT_KEY, on);
};
export const useTilt = () => useSyncExternalStore(subscribe, () => read(TILT_KEY), () => false);
export const useTiltAsked = () => useSyncExternalStore(subscribe, () => read(TILT_ASKED_KEY), () => true);

/** H1 (9): turns the late-evening dim off. */
export const writeLateDimOff = (on: boolean) => write("late-dim-off", on);
export const useLateDimOff = () => useSyncExternalStore(subscribe, () => read("late-dim-off"), () => false);

// Demo mode (work order 6 A3): for showing the dashboard. A display layer plus a refusal to save anything. It lives in
// this browser and ends when the browser is closed: a session cookie named "demo" marks it, and the server refuses every
// write while that cookie is present.
function setDemoCookie(on: boolean) {
  try {
    document.cookie = on ? "demo=1; path=/; SameSite=Lax" : "demo=; path=/; max-age=0; SameSite=Lax";
  } catch { /* Private browsing can make storage or cookies unavailable. */ }
}
export const writeDemo = (on: boolean) => {
  setDemoCookie(on);
  write(DEMO_KEY, on);
};
export const useDemo = () => useSyncExternalStore(subscribe, () => read(DEMO_KEY), () => false);
/** Privacy mode or demo mode: hide notes, documents, places and maps. */
// Hold sensitive views until this browser’s display preferences are known.
export const isDiscreetNow = () => read(PRIVACY_KEY) || read(DEMO_KEY);
export const useDiscreet = () => useSyncExternalStore(subscribe, isDiscreetNow, () => true);
/** Once per page load: a demo left on from an earlier browser session ends here (no session cookie any more). */
export function endStaleDemo() {
  try {
    if (read(DEMO_KEY) && !document.cookie.split("; ").some((c) => c === "demo=1")) write(DEMO_KEY, false);
  } catch { /* Private browsing can make storage or cookies unavailable. */ }
}
