"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import Link from "next/link";
import { RadioGroup } from "radix-ui";

import { useLiveValue } from "@/components/live/live-provider";
import { useDiscreet, useMotionAllowed } from "@/lib/motion-pref";

export type Lens = "all" | "month" | "uber" | "charging" | "family";
export type OrbitPlace = { name: string; visits: number; km: number; bearing: number; first: string; lens: Record<Lens, number> };
const LENSES: { id: Lens; label: string }[] = [
  { id: "all", label: "All" },
  { id: "month", label: "This month" },
  { id: "uber", label: "Uber" },
  { id: "charging", label: "Charging" },
  { id: "family", label: "Family" },
];

const RINGS = [2, 10, 50, 150];
const maxKm = (places: OrbitPlace[]) => Math.max(5, ...places.map((p) => p.km));
/** Compressed radius: distance from home on a square-root-like scale so far places still fit (0 to 1). */
const radius = (km: number, far: number) => Math.sqrt(Math.min(km, far) / far);

/**
 * Orbit (work order 7, P1, first version): home glows at the centre like a sun and every named destination is a planet. The planet's direction is its true compass
 * bearing from home (north is up), its distance follows real distance on a compressed scale with faint rings at 2, 10, 50 and 150 km, and its size follows how many
 * times the car arrived there. Planets drift very slowly with motion on. Names of the eight most visited places are shown; the rest are dust. A plain list below holds
 * every place for keyboard and screen-reader use. In Privacy, names become Place 1, 2, 3, directions are turned by a fixed amount, and home is not labelled.
 * Lenses (All, This month, Uber, Charging, Family) keep the places that count for each and size them by that count. Click a planet (or choose it in the list) for a card with its arrivals, distance, first arrival and a link to the Places page. Recent drives are comet arcs from home that fade over five days. While the car is driving, a bright blue-white comet sits at its live bearing and distance from home.
 */
export type Comet = { name: string; ageDays: number };

export function OrbitView({ places: allPlaces, recent = [], home = null }: { places: OrbitPlace[]; recent?: Comet[]; home?: { lat: number; lon: number } | null }) {
  // The live comet: while the car is driving, a bright comet at its real bearing and distance from home (live values, so it moves as the car does).
  const liveState = useLiveValue("state");
  const liveLat = Number(useLiveValue("latitude"));
  const liveLon = Number(useLiveValue("longitude"));
  const liveComet = liveState === "driving" && home && Number.isFinite(liveLat) && Number.isFinite(liveLon) && liveLat !== 0
    ? (() => {
        const dx = (liveLon - home.lon) * Math.cos((home.lat * Math.PI) / 180) * 111.32;
        const dy = (liveLat - home.lat) * 110.57;
        return { km: Math.hypot(dx, dy), bearing: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 };
      })()
    : null;
  const [lens, setLens] = useState<Lens>("all");
  // A lens keeps the places that count for it and sizes them by that count; the other places fade out of the sky and the list.
  const places = useMemo(() => allPlaces.filter((p) => p.lens[lens] > 0).map((p) => ({ ...p, visits: p.lens[lens] })), [allPlaces, lens]);
  const discreet = useDiscreet();
  const motion = useMotionAllowed();
  const ref = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const spots = useRef<{ x: number; y: number; r: number; name: string }[]>([]);
  const far = maxKm(places);
  const sorted = useMemo(() => [...places].sort((a, b) => b.visits - a.visits), [places]);
  const label = (p: OrbitPlace, i: number) => (discreet ? `Place ${i + 1}` : p.name);
  const turn = discreet ? 137 : 0; // a fixed rotation hides the true directions in Privacy

  const cometKm = liveComet?.km;
  const cometBearing = liveComet?.bearing;
  useEffect(() => {
    const cv = ref.current;
    if (!cv || places.length < 5) return;
    const g = cv.getContext("2d");
    if (!g) return;
    let raf = 0;
    let timer = 0;
    let t0 = performance.now();
    const draw = (now: number) => {
      const s = Math.min(cv.clientWidth, 720);
      if (s < 120) {
        // Not laid out yet (width 0 while the page is still opening): try again shortly instead of drawing with a negative radius.
        timer = window.setTimeout(() => (raf = requestAnimationFrame(draw)), 120);
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(s * dpr)) {
        cv.width = Math.round(s * dpr);
        cv.height = Math.round(s * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, s, s);
      const c = s / 2;
      const R = c - 24;
      const bg = g.createRadialGradient(c, c, 4, c, c, c);
      bg.addColorStop(0, "#1b1812");
      bg.addColorStop(1, "#08090c");
      g.fillStyle = bg;
      g.fillRect(0, 0, s, s);
      // rings
      g.lineWidth = 1;
      g.font = "10px system-ui, sans-serif";
      for (const km of RINGS) {
        if (km > far * 1.2) continue;
        const r = radius(km, far) * R;
        g.strokeStyle = "rgba(255,255,255,0.08)";
        g.beginPath();
        g.arc(c, c, r, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = "rgba(255,255,255,0.28)";
        g.fillText(`${km} km`, c + 4, c - r - 3);
      }
      // the sun
      const sun = g.createRadialGradient(c, c, 2, c, c, 34);
      sun.addColorStop(0, "rgba(255,226,160,1)");
      sun.addColorStop(0.3, "rgba(255,190,90,0.55)");
      sun.addColorStop(1, "rgba(255,170,60,0)");
      g.fillStyle = sun;
      g.beginPath();
      g.arc(c, c, 34, 0, Math.PI * 2);
      g.fill();
      // planets
      const drift = motion ? ((now - t0) / 1000) * 0.004 : 0; // radians a second: very slow
      const maxVisits = Math.max(...places.map((p) => p.visits));
      spots.current = [];
      const at = new Map<string, { x: number; y: number }>();
      sorted.forEach((p, i) => {
        const ang = ((p.bearing + turn) * Math.PI) / 180 + drift * (1 + (i % 5) * 0.2);
        const r = Math.max(26, radius(p.km, far) * R);
        const x = c + Math.sin(ang) * r;
        const y = c - Math.cos(ang) * r;
        const size = 2 + Math.sqrt(p.visits / maxVisits) * 9;
        spots.current.push({ x, y, r: Math.max(10, size + 4), name: p.name });
        at.set(p.name, { x, y });
        const on = hover === i || picked === p.name;
        const hue = 28 + ((i * 47) % 40);
        g.fillStyle = `hsla(${hue},70%,${on ? 78 : 62}%,${p.visits < 2 ? 0.6 : 0.95})`;
        g.beginPath();
        g.arc(x, y, size, 0, Math.PI * 2);
        g.fill();
        if (i < 8 || on) {
          g.fillStyle = "rgba(255,255,255,0.88)";
          g.textAlign = x > c ? "left" : "right";
          g.fillText(discreet ? `Place ${i + 1}` : p.name, x + (x > c ? size + 4 : -size - 4), y + 3);
        }
      });
      // Comets: each drive of the last five days is an arc from home to where it ended, fading with age.
      for (const cm of recent) {
        const to = at.get(cm.name);
        if (!to || cm.ageDays > 5) continue;
        const alpha = Math.max(0.12, 0.85 * (1 - cm.ageDays / 5));
        const mx = (c + to.x) / 2 + (to.y - c) * 0.18;
        const my = (c + to.y) / 2 - (to.x - c) * 0.18;
        g.strokeStyle = `rgba(255,230,170,${alpha})`;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(c, c);
        g.quadraticCurveTo(mx, my, to.x, to.y);
        g.stroke();
      }
      if (cometKm !== undefined && cometBearing !== undefined) {
        const ang = ((cometBearing + turn) * Math.PI) / 180;
        const r = Math.max(26, radius(cometKm, far) * R);
        const x = c + Math.sin(ang) * r;
        const y = c - Math.cos(ang) * r;
        const glow = g.createRadialGradient(x, y, 1, x, y, 18);
        glow.addColorStop(0, "rgba(255,255,255,1)");
        glow.addColorStop(0.3, "rgba(160,210,255,0.7)");
        glow.addColorStop(1, "rgba(120,180,255,0)");
        g.strokeStyle = "rgba(190,225,255,0.7)";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(c, c);
        g.lineTo(x, y);
        g.stroke();
        g.fillStyle = glow;
        g.beginPath();
        g.arc(x, y, 18, 0, Math.PI * 2);
        g.fill();
      }
      g.textAlign = "left";
      // About 12 frames a second, and none in a hidden tab (the next draw is simply not scheduled).
      if (motion && !document.hidden) timer = window.setTimeout(() => (raf = requestAnimationFrame(draw)), 80);
    };
    t0 = performance.now();
    raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(() => requestAnimationFrame(draw));
    ro.observe(cv);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      ro.disconnect();
    };
  }, [places, recent, motion, discreet, hover, picked, far, sorted, turn, cometKm, cometBearing]);

  const picker = (
    <RadioGroup.Root value={lens} onValueChange={(value) => {
      const next = LENSES.find((l) => l.id === value);
      if (next) setLens(next.id);
    }} aria-label="Lens" className="flex flex-wrap justify-center gap-2">
      {LENSES.map((l) => (
        <RadioGroup.Item key={l.id} value={l.id} className={`press min-h-11 rounded-full border px-4 text-sm ${lens === l.id ? "border-champagne text-champagne" : ""}`}>
          {l.label}
          <span className="ml-1 text-xs text-text-3">{allPlaces.filter((p) => p.lens[l.id] > 0).length}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
  if (places.length < 5)
    return (
      <div className="mx-auto grid max-w-3xl gap-3">
        {picker}
        <p className="t-subhead text-center text-text-2">{lens === "all" ? "Fewer than five places have been recorded, so there is no sky to draw yet." : `Fewer than five places match this lens (${places.length}), so there is no sky to draw. Try another lens.`}</p>
      </div>
    );
  const farthest = places.slice().sort((a, b) => b.km - a.km)[0];
  const top = sorted[0];
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3">
      {picker}
      <canvas
        ref={ref}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const sc = Math.min(r.width, 720) / r.width;
          const x = (e.clientX - r.left) * sc;
          const y = (e.clientY - r.top) * sc;
          const hit = spots.current.map((p) => ({ p, d: Math.hypot(p.x - x, p.y - y) })).filter((h) => h.d <= h.p.r).sort((a, b) => a.d - b.d)[0];
          setPicked(hit ? hit.p.name : null);
        }}
        className="mx-auto aspect-square w-full max-w-[720px] cursor-pointer rounded-2xl border" role="img" aria-label={`Orbit: ${places.length} places around home by direction and distance`} />
      <p className="t-subhead text-center text-text-2" data-private>
        {places.length} places so far. Farthest from home: {discreet ? "a place" : farthest.name} ({Math.round(farthest.km)} km). Most visited: {discreet ? "Place 1" : top.name}, {top.visits} {top.visits === 1 ? "time" : "times"}.
      </p>
      {picked ? (() => {
        const i = sorted.findIndex((x) => x.name === picked);
        const p = sorted[i];
        if (!p) return null;
        return (
          <aside aria-label="Selected place" className="grid gap-1 rounded-xl border border-champagne/50 bg-surface-1 p-3" data-private>
            <p className="t-headline">{label(p, i)}</p>
            <p className="t-subhead text-text-2">
              {p.visits} {p.visits === 1 ? "arrival" : "arrivals"}{lens === "all" ? "" : ` under this lens (${allPlaces.find((x) => x.name === p.name)?.visits ?? 0} in all)`} · {Math.round(p.km)} km from home · first arrival {discreet ? "hidden" : p.first}
            </p>
            <div className="flex flex-wrap gap-3">
              {discreet ? null : <Link href="/drives/places" className="t-footnote underline">Open the Places page</Link>}
              <button type="button" onClick={() => setPicked(null)} className="t-footnote min-h-11 underline">Close</button>
            </div>
          </aside>
        );
      })() : null}
      <details className="rounded-xl border bg-surface-1 p-3">
        <summary className="min-h-11 cursor-pointer py-2">All places as a list</summary>
        <ul className="grid gap-1 text-sm" data-private>
          {sorted.map((p, i) => (
            <li key={p.name} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="border-b">
              <button type="button" onClick={() => setPicked(p.name)} aria-pressed={picked === p.name} className="flex min-h-11 w-full items-center justify-between gap-3 py-1.5 text-left">
                <span>{label(p, i)}</span>
                <span className="text-text-2">
                  {p.visits} {p.visits === 1 ? "arrival" : "arrivals"} · {Math.round(p.km)} km away
                </span>
              </button>
            </li>
          ))}
        </ul>
      </details>
      <p className="t-footnote text-center text-text-3">North is up. Distance is compressed so far places fit; size is the number of arrivals. The rings are 2, 10, 50 and 150 km.</p>
    </div>
  );
}
