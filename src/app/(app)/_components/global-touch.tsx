"use client";

import { useEffect } from "react";

import { feedback } from "@/lib/feedback";

/**
 * H3 (22, 34): two small listeners for the whole app. A touch on anything with the .press class gives the light vibration
 * (and the soft tick if sounds are on); the last press point is kept as --ox and --oy, so a full-screen moment can open from
 * the thing that was tapped.
 */
export function GlobalTouch() {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const root = document.documentElement;
      root.style.setProperty("--ox", `${e.clientX}px`);
      root.style.setProperty("--oy", `${e.clientY}px`);
      if (e.pointerType === "touch" && (e.target as Element | null)?.closest(".press")) feedback();
    };
    window.addEventListener("pointerdown", down, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", down, { capture: true });
  }, []);
  return null;
}
