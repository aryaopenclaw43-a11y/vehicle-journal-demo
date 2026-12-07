"use client";

import { useEffect, useState } from "react";
import { RadioGroup } from "radix-ui";

import { cn } from "@/lib/cn";

import { useFeed } from "@/components/live/feed-status";
import { useCar } from "@/components/views/use-car";
import type { CarSnapshot } from "@/server/snapshot";

const TAU = Math.PI * 2;
const polar = (a: number, r: number) => [Math.sin(a) * r, -Math.cos(a) * r] as const;

/**
 * Watch face (work order 8, item 100, first version, one face of the four: a Chronograph): a round analogue face in Demo region time. The outer ring is the battery
 * (an arc to the real percent, green while charging); the small dial at six is today's distance; range sits under the twelve. The hands move once a second.
 * Not built: the other three faces, complications chosen by the owner, and the crown.
 */
function Chronograph({ snapshot }: { snapshot: CarSnapshot }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (now == null) return <div className="mx-auto aspect-square w-full max-w-md" aria-hidden="true" />;
  const parts = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23", timeZone: "UTC" }).formatToParts(new Date(now));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const h = n("hour");
  const m = n("minute");
  const s = n("second");
  const pct = car.battery == null ? null : Math.max(0, Math.min(100, car.battery));
  const arcEnd = ((pct ?? 0) / 100) * TAU;
  const R = 92;
  const [ax, ay] = polar(arcEnd, R);
  const km = snapshot.today?.km ?? 0;
  const kmEnd = Math.min(1, km / 100) * TAU;
  const [kx, ky] = polar(kmEnd, 14);
  const hand = (a: number, len: number, w: number, color: string) => {
    const [x, y] = polar(a, len);
    return <line x1="0" y1="0" x2={x} y2={y} stroke={color} strokeWidth={w} strokeLinecap="round" />;
  };
  return (
    <div className="mx-auto grid max-w-md gap-2">
      <svg viewBox="-110 -110 220 220" className="w-full" role="img" aria-label={`Watch face: ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}, battery ${pct == null ? "unavailable" : `${Math.round(pct)} percent`}`}>
        <circle r="106" fill="#0d0e11" stroke="#3a3d45" strokeWidth="3" />
        <circle r={R} fill="none" stroke="#23262c" strokeWidth="7" />
        {pct != null && pct > 0 ? <path d={`M0 ${-R} A${R} ${R} 0 ${arcEnd > Math.PI ? 1 : 0} 1 ${ax.toFixed(2)} ${ay.toFixed(2)}`} fill="none" stroke={car.charging ? "var(--good, #9cc5a1)" : "var(--accent, #d8c29d)"} strokeWidth="7" strokeLinecap="round" /> : null}
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * TAU;
          const [x1, y1] = polar(a, i % 5 === 0 ? 76 : 80);
          const [x2, y2] = polar(a, 84);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i % 5 === 0 ? "#e9e5db" : "#6a6d75"} strokeWidth={i % 5 === 0 ? 1.8 : 0.8} />;
        })}
        {[12, 3, 6, 9].map((d) => {
          const [x, y] = polar(((d % 12) / 12) * TAU, 66);
          return (
            <text key={d} x={x} y={y + 4} textAnchor="middle" fontSize="12" fill="#e9e5db" fontFamily="serif">
              {d}
            </text>
          );
        })}
        <text y="-34" textAnchor="middle" fontSize="8" fill="#9a968e" data-private>
          {car.range == null ? "-- km" : `${Math.round(car.range)} km`}
        </text>
        <g transform="translate(0 38)">
          <circle r="18" fill="#12141a" stroke="#3a3d45" />
          <path d={`M0 -14 A14 14 0 ${kmEnd > Math.PI ? 1 : 0} 1 ${kx.toFixed(2)} ${ky.toFixed(2)}`} fill="none" stroke="#d8c29d" strokeWidth="3" strokeLinecap="round" />
          <text y="3" textAnchor="middle" fontSize="8" fill="#e9e5db">
            {Math.round(km)}
          </text>
          <text y="28" textAnchor="middle" fontSize="6" fill="#9a968e">
            KM TODAY
          </text>
        </g>
        {hand(((h % 12) + m / 60) / 12 * TAU, 46, 4, "#f4f1ea")}
        {hand((m + s / 60) / 60 * TAU, 70, 2.6, "#f4f1ea")}
        {hand((s / 60) * TAU, 78, 1, "#e0574a")}
        <circle r="3.5" fill="#e0574a" />
      </svg>
      <p className="t-footnote text-center text-text-2">Demo region time · {pct == null ? "Battery unavailable" : `Battery ${Math.round(pct)}%`}{car.charging ? ", charging" : ""}. {reachable ? "" : "Saved values."}</p>
    </div>
  );
}

type Time = { h: number; m: number; s: number };
function useDemoTime(): Time | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (now == null) return null;
  const parts = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23", timeZone: "UTC" }).formatToParts(new Date(now));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { h: n("hour"), m: n("minute"), s: n("second") };
}
const two = (n: number) => String(n).padStart(2, "0");

/** Minimal: a plain face with thin hands and the battery percent as the only figure. */
function Minimal({ snapshot }: { snapshot: CarSnapshot }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const t = useDemoTime();
  if (!t) return <div className="mx-auto aspect-square w-full max-w-md" aria-hidden="true" />;
  const hand = (a: number, len: number, w: number) => {
    const [x, y] = polar(a, len);
    return <line x1="0" y1="0" x2={x} y2={y} stroke="#f4f1ea" strokeWidth={w} strokeLinecap="round" />;
  };
  return (
    <div className="mx-auto grid max-w-md gap-2">
      <svg viewBox="-100 -100 200 200" className="w-full" role="img" aria-label={`Minimal watch face ${two(t.h)}:${two(t.m)}, battery ${car.battery == null ? "unknown" : Math.round(car.battery)} percent`}>
        <circle r="96" fill="#0d0e11" stroke="#2a2d34" strokeWidth="2" />
        {[0, 3, 6, 9].map((i) => {
          const [x1, y1] = polar((i / 12) * TAU, 84);
          const [x2, y2] = polar((i / 12) * TAU, 92);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e9e5db" strokeWidth="2" />;
        })}
        <text y="10" textAnchor="middle" fontSize="34" fontFamily="serif" fill="var(--accent, #d8c29d)" data-private>
          {car.battery == null ? "--" : Math.round(car.battery)}%
        </text>
        {hand((((t.h % 12) + t.m / 60) / 12) * TAU, 50, 3)}
        {hand(((t.m + t.s / 60) / 60) * TAU, 78, 1.8)}
        <circle r="3" fill="#f4f1ea" />
      </svg>
    </div>
  );
}

/** Digital: an LCD-style readout: time, a battery bar, range and state. */
function Digital({ snapshot }: { snapshot: CarSnapshot }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const t = useDemoTime();
  const pct = car.battery == null ? null : Math.round(car.battery);
  return (
    <div className="mx-auto grid max-w-md gap-2 rounded-2xl border border-emerald-900/60 bg-[#0a1410] p-5 font-mono text-emerald-300" role="img" aria-label={`Digital watch face, ${t ? `${two(t.h)}:${two(t.m)}` : ""}, battery ${pct == null ? "unavailable" : `${pct} percent`}`}>
      <p className="text-center text-6xl tracking-wider tabular-nums">
        {t ? `${two(t.h)}:${two(t.m)}` : "--:--"}
        <span className="ml-1 text-2xl text-emerald-500">{t ? two(t.s) : "--"}</span>
      </p>
      <div className="h-4 overflow-hidden rounded bg-emerald-950" aria-hidden="true">
        {pct != null ? <div className="h-full bg-emerald-400" style={{ width: `${pct}%` }} /> : null}
      </div>
      <p className="flex flex-wrap justify-between gap-2 text-lg" data-private>
        <span>{pct == null ? "Battery unavailable" : `${pct}%`}</span>
        <span>{car.range == null ? "-- km" : `${Math.round(car.range)} km`}</span>
        <span className="uppercase">{car.charging ? "charging" : car.driving ? "driving" : "parked"}</span>
      </p>
    </div>
  );
}

/** Pilot: a 24-hour dial (midnight at the bottom, like a pilot's second-time-zone watch) with daylight hours marked and the battery as an inner arc. */
function Pilot({ snapshot }: { snapshot: CarSnapshot }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const t = useDemoTime();
  if (!t) return <div className="mx-auto aspect-square w-full max-w-md" aria-hidden="true" />;
  const dayFrac = (t.h + t.m / 60 + t.s / 3600) / 24;
  const pct = car.battery == null ? null : Math.max(0, Math.min(100, car.battery));
  const [hx, hy] = polar(dayFrac * TAU + Math.PI, 70);
  const endA = ((pct ?? 0) / 100) * TAU;
  const [ax, ay] = polar(endA, 38);
  return (
    <div className="mx-auto grid max-w-md gap-2">
      <svg viewBox="-100 -100 200 200" className="w-full" role="img" aria-label={`Pilot watch face, 24-hour dial ${two(t.h)}:${two(t.m)}, battery ${pct == null ? "unavailable" : `${Math.round(pct)} percent`}`}>
        <circle r="96" fill="#0d0e11" stroke="#3a3d45" strokeWidth="3" />
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * TAU + Math.PI;
          const [x1, y1] = polar(a, i % 6 === 0 ? 78 : 84);
          const [x2, y2] = polar(a, 90);
          const [tx, ty] = polar(a, 68);
          return (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={i >= 6 && i < 18 ? "#e9d9a8" : "#6a6d75"} strokeWidth={i % 6 === 0 ? 2 : 1} />
              {i % 6 === 0 ? (
                <text x={tx} y={ty + 3} textAnchor="middle" fontSize="9" fill="#e9e5db">
                  {i}
                </text>
              ) : null}
            </g>
          );
        })}
        <circle r="38" fill="none" stroke="#23262c" strokeWidth="6" />
        {pct != null && pct > 0 ? <path d={`M0 -38 A38 38 0 ${endA > Math.PI ? 1 : 0} 1 ${ax.toFixed(2)} ${ay.toFixed(2)}`} fill="none" stroke={car.charging ? "var(--good, #9cc5a1)" : "var(--accent, #d8c29d)"} strokeWidth="6" strokeLinecap="round" /> : null}
        <line x1="0" y1="0" x2={hx} y2={hy} stroke="#e0574a" strokeWidth="2" strokeLinecap="round" />
        <circle r="3" fill="#e0574a" />
        <text y="4" textAnchor="middle" fontSize="14" fill="#f4f1ea" stroke="#0d0e11" strokeWidth="3" paintOrder="stroke" fontFamily="serif" data-private>
          {pct == null ? "–" : `${Math.round(pct)}%`}
        </text>
      </svg>
    </div>
  );
}

const FACES = [
  { id: "chronograph", label: "Chronograph" },
  { id: "minimal", label: "Minimal" },
  { id: "digital", label: "Digital" },
  { id: "pilot", label: "Pilot" },
] as const;
type FaceId = (typeof FACES)[number]["id"];
const FACE_KEY = "journal.watchFace";

/**
 * Watch faces (work order 8, item 100): Home as a watch, four faces to choose from (Chronograph, Minimal, Digital, Pilot), the choice kept only in this browser.
 * All show Demo region time and the real battery; the Chronograph also shows range and today's distance. Not built: complications chosen by the owner and the crown.
 */
export function WatchFaceView({ snapshot }: { snapshot: CarSnapshot }) {
  const [face, setFace] = useState<FaceId>("chronograph");
  useEffect(() => {
    try {
      const v = localStorage.getItem(FACE_KEY);
      if (FACES.some((f) => f.id === v)) setFace(v as FaceId);
    } catch { /* The watch-face picker still works without browser storage. */ }
  }, []);
  const pick = (id: FaceId) => {
    setFace(id);
    try {
      localStorage.setItem(FACE_KEY, id);
    } catch { /* The watch-face picker still works without browser storage. */ }
  };
  return (
    <div className="grid gap-3">
      {face === "chronograph" ? <Chronograph snapshot={snapshot} /> : face === "minimal" ? <Minimal snapshot={snapshot} /> : face === "digital" ? <Digital snapshot={snapshot} /> : <Pilot snapshot={snapshot} />}
      <RadioGroup.Root value={face} onValueChange={(value) => {
        const next = FACES.find((f) => f.id === value);
        if (next) pick(next.id);
      }} aria-label="Watch face" className="flex flex-wrap justify-center gap-2">
        {FACES.map((f) => (
          <RadioGroup.Item key={f.id} value={f.id} className={cn("press min-h-11 rounded-full border px-4 text-sm", face === f.id && "border-champagne text-champagne")}>
            {f.label}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}
