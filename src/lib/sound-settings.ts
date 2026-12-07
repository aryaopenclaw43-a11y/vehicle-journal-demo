"use client";

import { useMemo, useSyncExternalStore } from "react";

export const SOUND_EVENTS = [
  { id: "tick", label: "Toggles and saves" },
  { id: "tab", label: "Page changes" },
  { id: "done", label: "Charging finished" },
  { id: "alert", label: "Dashboard alerts" },
  { id: "flip", label: "Flip-dot display" },
] as const;

export type SoundEvent = (typeof SOUND_EVENTS)[number]["id"];
type SoundSettings = { volume: number; muted: SoundEvent[] };
const KEY = "journal.sound-settings";
const CHANGED = "journal-sound-settings";
const DEFAULT: SoundSettings = { volume: 100, muted: [] };

function snapshot() {
  try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; }
}

function parse(raw: string): SoundSettings {
  try {
    if (!raw) return DEFAULT;
    const stored = JSON.parse(raw) as Partial<SoundSettings> | null;
    const volume = stored?.volume;
    const muted = Array.isArray(stored?.muted) ? stored.muted : [];
    return {
      volume: typeof volume === "number" && Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) : DEFAULT.volume,
      muted: SOUND_EVENTS.filter(({ id }) => muted.includes(id)).map(({ id }) => id),
    };
  } catch { return DEFAULT; }
}

function subscribe(callback: () => void) {
  window.addEventListener(CHANGED, callback);
  window.addEventListener("storage", callback);
  return () => { window.removeEventListener(CHANGED, callback); window.removeEventListener("storage", callback); };
}

export function useSoundSettings() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  return useMemo(() => parse(raw), [raw]);
}

export function readSoundSettings() {
  return parse(snapshot());
}

export function saveSoundSettings(value: SoundSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { return false; }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}
