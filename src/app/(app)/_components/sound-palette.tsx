"use client";

import { useEffect, useRef } from "react";

import { usePathname } from "next/navigation";

import { tone } from "@/lib/feedback";

/** G6 (22): the soft step tone when the page changes. It only sounds when sounds are on in Settings (off by default). */
export function SoundPalette() {
  const path = usePathname();
  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: play the tone once per route change.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    tone("tab");
  }, [path]);
  return null;
}
