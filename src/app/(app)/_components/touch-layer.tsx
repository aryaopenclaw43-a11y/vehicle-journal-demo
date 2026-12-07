"use client";

import { useEffect, useRef, useState } from "react";

import { usePathname } from "next/navigation";

import { sunTimes } from "@/lib/sun";
import { useMotionAllowed, usePrivacy } from "@/lib/motion-pref";
import { useTouches } from "@/lib/touches";

import { DrySpot, PageWipe, RefractionGlass } from "./glass-fx";
import { PenPlotter } from "./pen-plotter";
import { SeasonCard } from "./season-card";

/** The switched-on Touches that draw over every page (work order 8, K): the Horizon line and the Ambilight edges. Both are still effects, never in the way of a tap. */
const AREAS: Record<string, string> = { money: "Money", drives: "Drives", battery: "Battery", charging: "Charging", settings: "Settings", car: "Car", winter: "Winter", trips: "Trips", figures: "Figures", year: "The Year", recap: "Recap", glance: "Glance" };

/** Title cards (item 143): the area's name over black for a second, once per area per visit. */
function TitleCards() {
  const path = usePathname();
  const motion = useMotionAllowed();
  const seen = useRef(new Set<string>());
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    const area = path.split("/")[1] ?? "";
    const name = AREAS[area];
    if (!name || !motion || seen.current.has(area)) return;
    seen.current.add(area);
    setTitle(name);
    const done = () => setTitle(null);
    const t = window.setTimeout(done, 1000);
    window.addEventListener("pointerdown", done, { once: true });
    window.addEventListener("keydown", done, { once: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("pointerdown", done);
      window.removeEventListener("keydown", done);
    };
  }, [path, motion]);
  if (!title) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[80] grid place-items-center bg-black" style={{ animation: "touch-title 1s ease both" }}>
      <p className="t-serif text-5xl text-white sm:text-7xl">{title}</p>
    </div>
  );
}

/** Vault door (item 147): two steel halves close over the screen when Privacy turns on, and open when it turns off. About half a second. */
function VaultDoor() {
  const privacy = usePrivacy();
  const motion = useMotionAllowed();
  const first = useRef(true);
  const [phase, setPhase] = useState<"close" | "open" | null>(null);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!motion) return;
    setPhase(privacy ? "close" : "open");
    const t = window.setTimeout(() => setPhase(null), 520);
    return () => window.clearTimeout(t);
  }, [privacy, motion]);
  if (!phase) return null;
  const half = (side: "l" | "r") => (
    <div className="absolute inset-y-0 w-1/2 bg-gradient-to-b from-zinc-700 to-zinc-900" style={{ [side === "l" ? "left" : "right"]: 0, animation: `vault-${phase}-${side} 480ms ease-in-out both`, borderRight: side === "l" ? "6px solid #52525b" : undefined, borderLeft: side === "r" ? "6px solid #52525b" : undefined }}>
      <span className="absolute top-1/2 size-10 -translate-y-1/2 rounded-full border-4 border-zinc-500" style={{ [side === "l" ? "right" : "left"]: 20 }} />
    </div>
  );
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90] overflow-hidden">
      {half("l")}
      {half("r")}
    </div>
  );
}

export function TouchLayer({ rain = false }: { rain?: boolean }) {
  const { on } = useTouches();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (now == null) return null;

  let horizon = null;
  if (on.has("horizon")) {
    const sun = sunTimes(new Date(now));
    let k = 0.5;
    let isDay = true;
    if (sun) {
      const a = sun.sunrise.getTime();
      const b = sun.sunset.getTime();
      isDay = now >= a && now <= b;
      if (isDay) k = (now - a) / (b - a);
      else {
        // Night: the moon travels from sunset to the next sunrise (about 24 hours after this one).
        const start = now > b ? b : b - 86_400_000;
        const end = start + (a + 86_400_000 - b);
        k = Math.max(0, Math.min(1, (now - start) / (end - start)));
      }
    }
    horizon = (
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] bg-white/10">
        <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${k * 100}%`, background: isDay ? "#ffd27a" : "#cfd8ff", boxShadow: `0 0 8px ${isDay ? "#ffb347" : "#9db4ff"}` }} />
      </div>
    );
  }
  const ambi = on.has("ambilight") ? <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[55]" style={{ boxShadow: "inset 0 0 90px 10px rgba(217,191,140,0.22)" }} /> : null;
  return (
    <>
      <style>{`@keyframes touch-title{0%{opacity:0}20%{opacity:1}80%{opacity:1}100%{opacity:0}}@keyframes vault-close-l{from{transform:translateX(-100%)}to{transform:none}}@keyframes vault-close-r{from{transform:translateX(100%)}to{transform:none}}@keyframes vault-open-l{from{transform:none}to{transform:translateX(-100%)}}@keyframes vault-open-r{from{transform:none}to{transform:translateX(100%)}}`}</style>
      {horizon}
      {ambi}
      {on.has("titlecards") ? <TitleCards /> : null}
      {on.has("vault") ? <VaultDoor /> : null}
      {on.has("season-cards") ? <SeasonCard /> : null}
      {on.has("pen-plotter") ? <PenPlotter /> : null}
      {on.has("refraction") ? <RefractionGlass /> : null}
      {on.has("dry-spot") ? <DrySpot rain={rain} /> : null}
      {on.has("wiper-sweep") && rain ? <PageWipe kind="wiper" /> : on.has("smoke-wipes") ? <PageWipe kind="smoke" /> : null}
    </>
  );
}
