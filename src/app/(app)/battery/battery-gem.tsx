"use client";

import { useMotionAllowed } from "@/lib/motion-pref";
import { useTouches } from "@/lib/touches";

export function BatteryGem({ health }: { health: number | null }) {
  const { on } = useTouches();
  const motion = useMotionAllowed();
  if (!on.has("battery-gem") || health == null || !Number.isFinite(health)) return null;
  return <BatteryGemIcon health={health} motion={motion} />;
}

export function BatteryGemIcon({ health, motion = false }: { health: number; motion?: boolean }) {
  const clarity = Math.max(0, Math.min(1, health / 100));
  return (
    <svg aria-hidden="true" viewBox="0 0 48 42" className="h-9 w-10 shrink-0 text-champagne">
      <path d="M3 14 13 4h22l10 10-21 25z" fill="currentColor" fillOpacity={0.12 + clarity * 0.28} stroke="currentColor" />
      <path d="M3 14h42M13 4l4 10 7 25 7-25 4-10M17 14l7-10 7 10" fill="none" stroke="currentColor" strokeOpacity={0.35 + clarity * 0.6} />
      {motion && <path d="M38 1v8m-4-4h8" stroke="currentColor" opacity={clarity} className="animate-[breathe_4s_ease-in-out_infinite]" />}
    </svg>
  );
}
