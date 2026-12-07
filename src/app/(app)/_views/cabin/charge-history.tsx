"use client";

import { useEffect, useState } from "react";

import type { CabinDetails } from "./data";
import styles from "./cabin-motion.module.css";

type Points = CabinDetails["chargePoints"];

export function useChargePoints(initial: Points, session: string | null, sampleAt: number, kw: number | null) {
  const [history, setHistory] = useState<{ session: string; points: Points } | null>(null);
  const since = Date.parse(session ?? "");
  useEffect(() => {
    if (session == null) {
      setHistory(null);
      return;
    }
    if (!Number.isFinite(sampleAt) || kw == null || (Number.isFinite(since) && sampleAt < since)) return;
    setHistory((previous) => {
      const points = previous?.session === session ? previous.points : [];
      if (points.length && points[points.length - 1].at >= sampleAt) return previous;
      return { session, points: [...points.slice(-63), { at: sampleAt, kw }] };
    });
  }, [kw, sampleAt, session, since]);

  if (session == null) return [];
  const saved = initial.filter((p) => !Number.isFinite(since) || p.at >= since - 60_000);
  const lastSaved = saved.at(-1)?.at ?? -Infinity;
  return [...saved, ...(history?.session === session ? history.points.filter((p) => p.at > lastSaved) : [])].slice(-64);
}

export function ChargeHistory({ points, motion }: { points: Points; motion: boolean }) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || last.at <= first.at) return null;
  const ceiling = Math.max(1, ...points.map((p) => p.kw));
  const line = points.map((p, i) => {
    const x = 4 + 152 * (p.at - first.at) / (last.at - first.at);
    const y = 31 - 26 * p.kw / ceiling;
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");

  return (
    <svg role="img" aria-label="Recorded charging power over time" viewBox="0 0 160 36" className="mx-auto w-[80%] max-w-[10rem]">
      <path d="M4 31 H156" stroke="white" strokeOpacity="0.25" />
      <path d={line} pathLength={1} fill="none" stroke="#5fcf8a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={motion ? styles.chargeLine : undefined} />
    </svg>
  );
}
