"use client";

import { useEffect } from "react";

import { isNight } from "@/lib/sun";

/**
 * L4: "Automatic at sunset". Switches the page between Obsidian (dark) and Night drive at sunset and sunrise,
 * checked once a minute. The server picks the right one for the first paint; this keeps it right while the page is open.
 */
export function AutoNight() {
  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.theme = isNight(new Date()) ? "night" : "dark";
    };
    apply();
    const id = window.setInterval(apply, 60_000);
    return () => window.clearInterval(id);
  }, []);
  return null;
}
