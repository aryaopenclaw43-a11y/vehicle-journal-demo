"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/cn";
import { freshness, useFreshnessOn } from "@/lib/freshness";

const TONE = { fresh: "bg-good", recent: "bg-warn", old: "bg-text-3" } as const;

/** A tiny dot in a card's corner showing how old the card's newest source is. The colour is never the only cue: the label says the time. */
export function FreshnessDot({ asOf, source, className }: { asOf: string; source?: string; className?: string }) {
  const on = useFreshnessOn();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (!on || now == null) return null;
  const f = freshness(asOf, now);
  if (!f) return null;
  const label = `${source ? `${source}: ` : ""}data ${f.label}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-freshness={f.tier}
      className={cn("pointer-events-none absolute top-2 right-2 z-10 block size-2 rounded-full ring-2 ring-surface-1", TONE[f.tier], className)}
      style={{ height: 8 }}
    />
  );
}
