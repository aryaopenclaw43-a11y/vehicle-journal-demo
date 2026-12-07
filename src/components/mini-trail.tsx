"use client";

import { useEffect, useRef, useState } from "react";

import { usePrivacy } from "@/lib/motion-pref";

type Track = { t: number[]; lon: number[]; lat: number[] };

/**
 * G2 (8): a tiny gold light-trail picture of one day's drives, drawn from that day's bounded track (the Time Machine's own
 * endpoint). It is just a line on black, so it shows no street names; privacy mode hides it all the same.
 */
export function MiniTrail({ day, driveId, lazy = false, className }: { day?: string; driveId?: number; lazy?: boolean; className?: string }) {
  const privacy = usePrivacy();
  const [d, setD] = useState<string | null>(null);
  const box = useRef<SVGSVGElement | HTMLSpanElement>(null);
  const [seen, setSeen] = useState(!lazy);
  // A list of tickets only fetches the trails that scroll into view.
  useEffect(() => {
    if (seen || !box.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { rootMargin: "200px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    if (privacy || !seen) return setD(null);
    const c = new AbortController();
    fetch(driveId != null ? `/api/drives/${driveId}/track` : `/api/timeline/${day}/track`, { signal: c.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Track>) : null))
      .then((tr) => {
        if (!tr || tr.t.length < 2) return setD(null);
        const k = Math.cos((tr.lat[0] * Math.PI) / 180);
        const xs = tr.lon.map((x) => x * k);
        const ys = tr.lat.map((y) => -y);
        const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        const s = 84 / Math.max(x1 - x0, y1 - y0, 1e-9);
        const ox = 6 + (84 - (x1 - x0) * s) / 2;
        const oy = 6 + (84 - (y1 - y0) * s) / 2;
        let path = "";
        let last = -1;
        xs.forEach((x, i) => {
          const gap = last >= 0 && tr.t[i] - tr.t[last] >= 300;
          path += `${i === 0 || gap ? "M" : "L"}${((x - x0) * s + ox).toFixed(1)} ${((ys[i] - y0) * s + oy).toFixed(1)} `;
          last = i;
        });
        setD(path);
      })
      .catch(() => undefined);
    return () => c.abort();
  }, [day, driveId, privacy, seen]);
  if (!d) return lazy && !privacy ? <span ref={box as React.RefObject<HTMLSpanElement>} className={className ?? "size-14 shrink-0 rounded-lg bg-black"} aria-hidden="true" /> : null;
  return (
    <svg viewBox="0 0 96 96" role="img" aria-label={driveId != null ? "The drive as a light trail" : `The day's drives as a light trail, ${day}`} className={className ?? "size-14 shrink-0 rounded-lg bg-black"}>
      <path d={d} fill="none" stroke="#d8c29d" strokeOpacity="0.3" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#fff1cf" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
