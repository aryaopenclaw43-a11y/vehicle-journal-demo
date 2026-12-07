"use client";

import { useEffect, useRef, useState } from "react";

import { usePathname } from "next/navigation";

import { useMotionAllowed } from "@/lib/motion-pref";

/**
 * True refraction glass (work order 8, item 135, a Touch): the glass surfaces (top bar, sheets, popovers, menus) bend the picture behind them through an SVG
 * displacement filter. Chromium browsers only. It stays off on phones, with reduced motion, and when the first sixty frames are slow, so a weak machine keeps the
 * normal glass. Turning the Touch off removes the filter at once.
 */
export function RefractionGlass() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const brands =
      (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands ?? [];
    const chromium = brands.some((b) => /Chromium|Edge/.test(b.brand));
    const phone = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!chromium || phone || calm) return;
    let frames = 0;
    let last = performance.now();
    let total = 0;
    let id = 0;
    const tick = (t: number) => {
      total += t - last;
      last = t;
      frames++;
      if (frames < 60) id = requestAnimationFrame(tick);
      else setOk(total / frames < 24);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-refraction", ok);
    return () => document.documentElement.removeAttribute("data-refraction");
  }, [ok]);
  if (!ok) return null;
  return (
    <svg aria-hidden="true" width="0" height="0" className="pointer-events-none absolute">
      <filter id="journal-refraction" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.012 0.02" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="14" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

/** Dry spot (item 140, a Touch): with a mouse, on rainy days, the faint raindrops of the weather layer part around the pointer. The pointer position goes into two CSS variables. */
export function DrySpot({ rain }: { rain: boolean }) {
  useEffect(() => {
    if (!rain || !window.matchMedia("(pointer: fine)").matches) return;
    const root = document.documentElement;
    root.setAttribute("data-dry-spot", "");
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      root.style.setProperty("--dry-x", `${e.clientX}px`);
      root.style.setProperty("--dry-y", `${e.clientY}px`);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      root.removeAttribute("data-dry-spot");
      root.style.removeProperty("--dry-x");
      root.style.removeProperty("--dry-y");
    };
  }, [rain]);
  return null;
}

/**
 * Wiper sweep (item 141) and Smoke wipes (item 142), both Touches: changing pages plays one 480 ms sweep across the screen. The wiper is used on rainy days; smoke
 * drifts left to right on other days when only Smoke wipes is on. Nothing plays with motion off, on the first page of a visit, or when only the hash or query changes.
 */
export function PageWipe({ kind }: { kind: "wiper" | "smoke" }) {
  const path = usePathname();
  const motion = useMotionAllowed();
  const first = useRef(true);
  const [run, setRun] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page path is the trigger, a wipe plays on every page change.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!motion) return;
    setRun((n) => n + 1);
    const t = window.setTimeout(() => setRun(0), 520);
    return () => window.clearTimeout(t);
  }, [path, motion]);
  if (!run) return null;
  return (
    <div
      aria-hidden="true"
      key={run}
      className={`pointer-events-none fixed inset-0 z-[70] overflow-hidden ${kind === "wiper" ? "page-wiper" : "page-smoke"}`}
    >
      <span />
    </div>
  );
}
