"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

import { DEFAULT_WORLD, WORLDS, type WorldId } from "./journal-themes";
export { WORLDS, type WorldId } from "./journal-themes";

export const WORLD_KEY = "journal.world";
const EVENT = "journal-world";
let temporaryWorld: WorldId | null = null;

function sub(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
const read = (): WorldId => {
  if (temporaryWorld) return temporaryWorld;
  let cookie: string | undefined;
  try { cookie = document.cookie.match(/(?:^|; )journal-world=([^;]+)/)?.[1]; } catch { /* Use the local preference if accessible. */ }
  try {
    const v = cookie ?? localStorage.getItem(WORLD_KEY);
    return WORLDS.some((w) => w.id === v) ? (v as WorldId) : DEFAULT_WORLD;
  } catch {
    return DEFAULT_WORLD;
  }
};
export const InitialWorld = createContext<WorldId>(DEFAULT_WORLD);
export function useWorld() {
  const initial = useContext(InitialWorld);
  return useSyncExternalStore(sub, read, () => initial);
}
export function setWorld(id: WorldId) {
  let saved = false;
  try {
    document.cookie = `journal-world=${id}; Path=/; Max-Age=31536000; SameSite=Lax`;
    saved = document.cookie.split("; ").includes(`journal-world=${id}`);
  } catch { /* Local storage may still be available. */ }
  try {
    localStorage.setItem(WORLD_KEY, id);
    saved ||= localStorage.getItem(WORLD_KEY) === id && !document.cookie.includes("journal-world=");
  } catch { /* Keep the selected world for the current session. */ }
  temporaryWorld = saved ? null : id;
  window.dispatchEvent(new Event(EVENT));
  return saved;
}
