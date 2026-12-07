"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";
import { Btn } from "@/components/kit";
import { useFeed } from "@/components/live/feed-status";
import { LazyMap } from "@/components/map/lazy-map";
import { useCar } from "@/components/views/use-car";
import { useDiscreet, useMotionAllowed } from "@/lib/motion-pref";
import { cabinDaylight } from "../cabin/lighting";
import type { CarSnapshot } from "@/server/snapshot";

type Weather = "clear" | "cloud" | "rain" | "snow";

/**
 * The Snow Globe (work order 7, F1, first version): the local map inside a round glass dome with a soft base. The weather falls inside it: snow or rain from the
 * daily forecast, and a "Shake" button that sends a flurry through whatever the weather is. The car sits at its real position (live when the feed is live, otherwise
 * the last saved place). Readouts are engraved on the base. In Privacy the globe shows the city centre and no car. With motion off there are no particles.
 * The real hour tints the dome (warm at dusk, cool and dark at night). Not built yet: exaggerated building height, sun-driven shadows, window lights, roofs that whiten, orbiting camera, a real shake on the phone.
 */
export function SnowGlobeView({ snapshot, weather, fallback, tiles, theme, today }: { snapshot: CarSnapshot; weather: Weather; fallback: { lat: number; lon: number; heading: number | null } | null; tiles: "local" | "none"; theme: "dark" | "light"; today: string }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const discreet = useDiscreet();
  const motion = useMotionAllowed();
  const [shake, setShake] = useState(0);
  const [mapStatus, setMapStatus] = useState<"loading" | "ready" | "unavailable">(tiles === "none" ? "unavailable" : "loading");
  const [attempt, setAttempt] = useState(0);
  const globeReady = mapStatus === "ready";
  const weatherLabel = weather === "cloud" ? "Cloudy" : weather[0].toUpperCase() + weather.slice(1);
  useEffect(() => {
    if (mapStatus !== "loading") return;
    const timer = window.setTimeout(() => setMapStatus("unavailable"), 15_000);
    return () => window.clearTimeout(timer);
  }, [mapStatus]);
  const lat = car.lat ?? fallback?.lat ?? null;
  const lon = car.lon ?? fallback?.lon ?? null;
  const place = !discreet && lat != null && lon != null ? { lon, lat, heading: fallback?.heading ?? null, driving: car.driving } : null;
  const temp = car.outside == null ? "not reported" : `${Math.round(car.outside)} °C`.replace("-", "−");
  const state = car.state ?? "asleep";
  // The real hour tints the dome: warm near sunset, cool and dark at night (the moon tint). Computed after mount so the server and browser agree.
  const [light, setLight] = useState<number | null>(null);
  useEffect(() => {
    const set = () => setLight(cabinDaylight(Date.now(), new URLSearchParams(window.location.search).get("light") ?? undefined));
    set();
    const t = window.setInterval(set, 60_000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-xl gap-3">
      <p className="text-center text-sm text-text-2">Demo region forecast · {weatherLabel} · Outside {temp}</p>
      <div className="relative mx-auto w-full max-w-[34rem]">
        <div className="relative aspect-square w-full overflow-hidden rounded-full border-[6px] border-white/15 bg-black shadow-[inset_0_0_60px_rgba(255,255,255,0.08),0_20px_50px_rgba(0,0,0,0.5)]">
          {tiles !== "none" && mapStatus !== "unavailable" && <LazyMap key={attempt} onSceneStatus={setMapStatus} car={place} artLook="orbit" globe={light == null ? "day" : light > 0.55 ? "day" : light > 0.12 ? "dusk" : "night"} theme={theme} tiles={tiles} label="Snow Globe map" className="size-full" pitch={62} />}
          {!globeReady && <img src="/views/skies/sky-dusk-960.webp" alt="Illustrated dusk sky" className="absolute inset-0 size-full object-cover" />}
          <Particles weather={weather} shake={shake} on={motion && globeReady} />
          {light != null && light < 1 ? <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full" style={{ background: light > 0.05 ? "rgba(255,150,70,0.28)" : "rgba(20,40,110,0.5)", mixBlendMode: "multiply", opacity: light > 0.05 ? 1 - light + 0.2 : 1 }} /> : null}
          {/* Glass: a highlight arc and a soft vignette */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full" style={{ background: "radial-gradient(120% 90% at 30% 15%, rgba(255,255,255,0.22), rgba(255,255,255,0) 38%), radial-gradient(100% 100% at 50% 50%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.55) 100%)" }} />
        </div>
        <div className="-mt-6 grid gap-1 rounded-b-[2rem] rounded-t-xl border bg-gradient-to-b from-surface-2 to-surface-1 px-5 pb-4 pt-8 text-center">
          <p className="t-serif text-sm tracking-[0.2em] text-text-2 uppercase">{new Date(`${today}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", dateStyle: "long" })}</p>
          <p className="t-serif text-base text-text-1" data-private>
            {car.battery == null ? "–" : `${Math.round(car.battery)}%`} · {car.range == null ? "–" : `${Math.round(car.range)} km`} · {temp} · {state}
          </p>
          {!reachable ? <p className="t-footnote text-text-3">Saved values (the car is not reporting live).</p> : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Btn onClick={() => setShake((n) => n + 1)} disabled={!motion || !globeReady}>Shake</Btn>
        {!motion ? <span className="t-footnote text-text-2">Motion is off, so the globe stays still.</span> : null}
      </div>
      {!globeReady && <div className="flex flex-wrap items-center justify-center gap-2">
        <p role="status" className="text-sm text-text-2">{mapStatus === "loading" ? "Opening the globe…" : "Map detail is unavailable."}</p>
        {mapStatus === "unavailable" && tiles !== "none" && <Btn onClick={() => { setAttempt((key) => key + 1); setMapStatus("loading"); }}>Retry globe</Btn>}
        <Btn asChild><Link href="/?view=map">Open simple map</Link></Btn>
      </div>}
      <p className="t-footnote text-center text-text-2">
        {discreet ? "Privacy is on: the globe shows the city centre and hides the car. " : place ? "" : "The car's position is not known yet. "}
        The weather is today's forecast for Demo region ({weather === "clear" ? "clear" : weather === "cloud" ? "cloudy" : weather}). The map look is an illustration: buildings are drawn 2.4 times their real height, their shadows are flat shapes that follow the hour (none at night), and after dark about a third of them show lit windows picked from their heights, not from real lights.
      </p>
    </div>
  );
}

/** Falling snow or rain on a transparent canvas, plus a flurry when shaken. It draws only while there is something to draw, and not at all with motion off. */
function Particles({ weather, shake, on }: { weather: Weather; shake: number; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const burst = useRef(0);
  useEffect(() => {
    if (shake > 0) burst.current = 4; // seconds of flurry
  }, [shake]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new shake wakes the canvas after it has stopped drawing.
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !on) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const size = () => {
      const r = cv.getBoundingClientRect();
      cv.width = Math.max(1, Math.round(r.width));
      cv.height = Math.max(1, Math.round(r.height));
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    type P = { x: number; y: number; v: number; d: number; r: number };
    const parts: P[] = [];
    const spawn = (n: number) => {
      for (let i = 0; i < n; i++) parts.push({ x: Math.random() * cv.width, y: -5 - Math.random() * cv.height * 0.2, v: 0.5 + Math.random(), d: (Math.random() - 0.5) * 0.6, r: 1 + Math.random() * 2 });
    };
    let visible = true;
    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    visibility.observe(cv);
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || document.hidden || document.querySelector("[role=dialog]")) {
        raf = requestAnimationFrame(step);
        return;
      }
      const flurry = burst.current > 0;
      if (flurry) burst.current -= dt;
      const rate = (weather === "snow" ? 22 : weather === "rain" ? 70 : 0) + (flurry ? 140 : 0);
      acc += rate * dt;
      while (acc >= 1 && parts.length < 600) {
        spawn(1);
        acc -= 1;
      }
      g.clearRect(0, 0, cv.width, cv.height);
      const rainy = weather === "rain" && !flurry;
      g.fillStyle = "rgba(255,255,255,0.9)";
      g.strokeStyle = "rgba(190,210,255,0.55)";
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        const speed = (rainy ? 380 : 55) * p.v;
        p.y += speed * dt;
        p.x += (rainy ? -30 : p.d * 40 + Math.sin(p.y / 18) * 8) * dt;
        if (p.y > cv.height + 5) {
          parts.splice(i, 1);
          continue;
        }
        if (rainy) {
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x + 3, p.y - 12);
          g.stroke();
        } else {
          g.beginPath();
          g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          g.fill();
        }
      }
      // Stop drawing when nothing falls and nothing is falling any more.
      if (rate === 0 && parts.length === 0) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const wake = window.setInterval(() => {
      if (!raf && (burst.current > 0 || weather === "snow" || weather === "rain")) raf = requestAnimationFrame(step);
    }, 500);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(wake);
      ro.disconnect();
      visibility.disconnect();
    };
  }, [weather, on, shake]);
  return <div aria-hidden="true" className="pointer-events-none absolute inset-0"><canvas ref={ref} className="size-full" /></div>;
}
