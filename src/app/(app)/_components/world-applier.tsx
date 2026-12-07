"use client";

import { type ReactNode, useEffect } from "react";

import { journalTheme } from "@/lib/journal-themes";
import { InitialWorld, WORLDS, useWorld } from "@/lib/worlds";

/** Puts the chosen World on the page as data-world (nothing is drawn). */
export function WorldApplier() {
  const world = useWorld();
  useEffect(() => {
    const el = document.documentElement;
    if (world === "none") el.removeAttribute("data-world");
    else el.setAttribute("data-world", world);
    const skin = journalTheme(world);
    el.toggleAttribute("data-journal-skin", !!skin);
    if (!document.cookie.split("; ").some((part) => part.startsWith("theme="))) el.dataset.theme = skin?.mode ?? "dark";
  }, [world]);
  return null;
}

export function WorldProvider({ cookie, children }: { cookie?: string; children: ReactNode }) {
  const initial = WORLDS.find((world) => world.id === cookie)?.id ?? "car-world";
  return <InitialWorld.Provider value={initial}>{children}</InitialWorld.Provider>;
}
