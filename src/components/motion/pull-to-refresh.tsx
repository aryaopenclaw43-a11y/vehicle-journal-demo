"use client";

import { useEffect, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { RefreshCw } from "lucide-react";

const THRESHOLD = 80;

/** Phone only: drag down from the top of the page to reload the data. Does nothing with a mouse. */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const onStart = (e: TouchEvent) => {
      const el = e.target as HTMLElement | null;
      // Not inside a sheet, a scrolling box or an interactive chart.
      if (window.scrollY > 0 || el?.closest("[role=dialog], svg, .maplibregl-map, iframe")) {
        start.current = null;
        return;
      }
      start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current == null) return;
      const d = e.touches[0].clientY - start.current;
      setPull(d > 0 ? Math.min(d * 0.5, 110) : 0);
    };
    const onEnd = () => {
      if (start.current == null) return;
      start.current = null;
      setPull((p) => {
        if (p >= THRESHOLD * 0.5) {
          setBusy(true);
          router.refresh();
          setTimeout(() => setBusy(false), 900);
        }
        return 0;
      });
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [router]);

  const show = pull > 8 || busy;
  return (
    <div
      aria-hidden={!show}
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center"
      style={{ transform: `translateY(${busy ? 56 : Math.max(0, pull) + 8}px)`, opacity: show ? 1 : 0, transition: pull ? "none" : "transform 200ms, opacity 200ms" }}
    >
      <span className="material grid size-10 place-items-center rounded-full">
        <RefreshCw className={`size-5 text-champagne ${busy ? "animate-spin" : ""}`} style={busy ? undefined : { transform: `rotate(${pull * 3}deg)` }} aria-hidden />
        <span className="sr-only">{busy ? "Refreshing" : "Release to refresh"}</span>
      </span>
    </div>
  );
}
