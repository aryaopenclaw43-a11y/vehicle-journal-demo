"use client";

import Link from "next/link";
import { useState } from "react";

import { useDiscreet } from "@/lib/motion-pref";

export function DailyCoverThumb({ day }: { day: string }) {
  const discreet = useDiscreet();
  const [missing, setMissing] = useState<string | null>(null);
  if (discreet || missing === day) return null;
  return (
    <Link data-private href={`/mind/covers?before=${day}`} className="inline-flex min-h-11 w-fit items-center gap-2 text-sm text-champagne underline">
      {/* biome-ignore lint/performance/noImgElement: private, uncached local SVG */}
      <img src={`/api/daily-cover?day=${day}`} alt="" loading="lazy" decoding="async" width="44" height="56" onError={() => setMissing(day)} className="h-14 w-11 rounded object-cover" />
      <span>Cover for {day}</span>
    </Link>
  );
}
