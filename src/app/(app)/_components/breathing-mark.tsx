"use client";

import { useLive } from "@/components/live/live-provider";
import { cn } from "@/lib/cn";

/** H3 (32): the sidebar mark pulses slowly in green while the car charges. */
export function BreathingMark() {
  const { snap } = useLive();
  const charging = snap?.values.state?.value === "charging";
  return (
    // biome-ignore lint/performance/noImgElement: tiny static SVG from /icon.svg
    <img src="/icon.svg" alt="" width={32} height={32} className={cn("size-8 shrink-0 rounded-[8px]", charging && "logo-breathe")} />
  );
}
