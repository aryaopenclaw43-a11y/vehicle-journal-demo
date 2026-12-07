"use client";

import { useTouches } from "@/lib/touches";

/** The "ON SHIFT" neon sign (Touch). Shown only while a shift is running and the touch is on. One soft flicker at start, none with motion off. */
export function NeonShiftSign({ running, className = "" }: { running: boolean; className?: string }) {
  const { on } = useTouches();
  if (!running || !on.has("neon-sign")) return null;
  return (
    <span role="status" className={`neon-sign ${className}`}>
      ON SHIFT
    </span>
  );
}
