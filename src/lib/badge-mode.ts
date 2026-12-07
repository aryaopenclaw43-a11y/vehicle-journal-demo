"use client";

import { useSyncExternalStore } from "react";

export type BadgeMode = "battery" | "attention" | "off";
const KEY = "journal.badge-mode";
const CHANGED = "journal-badge-mode";

function mode(): BadgeMode {
  try {
    const value = localStorage.getItem(KEY);
    if (value === "attention" || value === "off") return value;
  } catch { /* Default to the existing battery badge. */ }
  return "battery";
}

function subscribe(callback: () => void) {
  window.addEventListener(CHANGED, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(CHANGED, callback); window.removeEventListener("storage", callback); };
}

export function useBadgeMode() {
  return useSyncExternalStore(subscribe, mode, () => "battery" as const);
}

export function writeBadgeMode(value: BadgeMode) {
  try { localStorage.setItem(KEY, value); } catch { return; }
  window.dispatchEvent(new Event(CHANGED));
}
