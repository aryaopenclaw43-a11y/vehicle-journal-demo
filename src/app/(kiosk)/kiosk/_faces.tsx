"use client";

import type { ReactNode } from "react";

import Link from "next/link";

import { X } from "lucide-react";

import { FlipDotPanel } from "@/app/(app)/_views/flip-dots/view";
import { Car3D } from "@/components/car-3d";
import { RingGauge } from "@/components/kit";
import { Turntable } from "@/components/stage3d/turntable";

export type Face = "classic" | "hologram" | "clock" | "garage3d" | "flipdot" | "command";

type Common = {
  clock: string;
  day: string;
  motion: boolean;
  pct: number;
  battery: number | null;
  range: number | null;
  limit: number | null;
  status: string;
  plugged: boolean;
  charging: boolean;
  asleep: boolean;
  dim: boolean;
  drift: { x: number; y: number };
  today: { km: number; kwh: number } | null;
  attention: string | null;
  departure: string | null;
  lateDim: boolean;
};

export function FacePicker({ face }: { face: Face }) {
  return (
    <nav aria-label="Kiosk face" className="absolute bottom-[calc(16px+env(safe-area-inset-bottom))] left-1/2 z-10 flex w-max max-w-[calc(100%_-_24px)] -translate-x-1/2 flex-wrap justify-center gap-1 rounded-3xl border bg-surface-1/70 p-1 backdrop-blur">
      {(["classic", "hologram", "clock", "garage3d", "flipdot", "command"] as const).map((f) => (
        <Link key={f} href={`/kiosk?face=${f}`} aria-current={face === f ? "page" : undefined} className={`press inline-flex min-h-11 items-center rounded-full px-2.5 text-sm capitalize md:px-4 ${face === f ? "bg-surface-3 font-semibold" : "text-text-2"}`}>
          {f === "garage3d" ? "Garage 3D" : f === "flipdot" ? "Flip-dot" : f}
        </Link>
      ))}
    </nav>
  );
}

const Leave = () => (
  <Link href="/" aria-label="Leave the kiosk screen" className="press absolute top-[calc(16px+env(safe-area-inset-top))] right-4 z-10 grid size-11 place-items-center rounded-full text-text-3 hover:bg-surface-3">
    <X className="size-6" aria-hidden />
  </Link>
);

const Frame = ({ c, className, children }: { c: Common; className?: string; children: ReactNode }) => (
  <div className={className} style={{ filter: c.dim || c.lateDim ? `brightness(${c.lateDim ? 0.3 : 0.35})` : undefined, transition: c.motion ? "filter 1.5s ease" : undefined }}>
    {children}
  </div>
);

/** G1 (1): the hologram face. HUD panels in hairline cyan and amber around the 3D car, which gets a CSS treatment. */
export function HologramFace({ c }: { c: Common }) {
  return (
    <Frame c={{ ...c, lateDim: false }} className="holo relative grid min-h-dvh place-items-center overflow-hidden p-6">
      <Leave />
      <div className="relative grid w-full max-w-5xl gap-4 md:grid-cols-[1fr_minmax(0,1.2fr)_1fr] md:items-center" style={{ transform: `translate(${c.drift.x}px, ${c.drift.y}px)`, transition: c.motion ? "transform 4s ease" : undefined }}>
        <div className="grid gap-4">
          <div className="holo-panel flex items-center gap-4">
            <RingGauge percent={c.pct} limit={c.limit} charging={c.charging} size={96} stroke={7} label={c.battery == null ? "Battery reading unavailable" : `Battery ${Math.round(c.pct)} percent`}>
              <span className="figure t-title-2">{c.battery == null ? "–" : Math.round(c.battery)}%</span>
            </RingGauge>
            <div>
              <p className="holo-label">Battery</p>
              <p className="t-headline">{c.status}</p>
            </div>
          </div>
          <div className="holo-panel">
            <p className="holo-label">Range</p>
            <p className="t-title-1 figure">
              {c.range == null ? "–" : Math.round(c.range)}
              <span className="unit"> km</span>
            </p>
          </div>
        </div>
        <div className="holo-stage" style={{ opacity: c.asleep ? 0.35 : 1 }}>
          <Car3D className="holo-car" percent={c.pct} limit={c.limit} plugged={c.plugged} charging={c.charging} label={c.battery == null ? "Car, battery reading unavailable" : `Car, battery ${Math.round(c.pct)} percent`} />
          <div className="holo-base" aria-hidden="true" />
        </div>
        <div className="grid gap-4">
          <div className="holo-panel holo-amber">
            <p className="holo-label">Today</p>
            <p className="t-title-2 figure">{c.today ? `${c.today.km < 10 ? c.today.km.toFixed(1) : Math.round(c.today.km)} km` : "–"}</p>
          </div>
          <div className="holo-panel holo-amber">
            <p className="holo-label">Needs attention</p>
            <p className="t-subhead">{c.attention ?? "Nothing right now"}</p>
          </div>
          <div className="holo-panel">
            <p className="holo-label">Time</p>
            <p className="t-title-1 figure">{c.clock}</p>
          </div>
        </div>
      </div>
      <FacePicker face="hologram" />
    </Frame>
  );
}

/** G6 (24): the ambient clock, made for a phone on a charger in landscape. Dims after 10 p.m. Demo region time. */
export function ClockFace({ c }: { c: Common }) {
  return (
    <Frame c={c} className="relative grid min-h-dvh place-items-center overflow-hidden p-6 text-center">
      <Leave />
      <div className="grid justify-items-center gap-3" style={{ transform: `translate(${c.drift.x}px, ${c.drift.y}px)`, transition: c.motion ? "transform 4s ease" : undefined }}>
        <p className="t-serif figure" style={{ fontSize: "clamp(96px, 26vw, 280px)", lineHeight: 1, letterSpacing: "-0.02em", fontWeight: 300 }}>
          {c.clock.replace(/\s?[ap]\.m\./i, "")}
        </p>
        <p className="t-serif text-text-2" style={{ fontSize: "clamp(18px, 3vw, 32px)" }}>
          {c.day}
        </p>
        <p className="t-title-1 figure">
          {c.battery == null ? "–" : Math.round(c.battery)}
          <span className="unit text-text-2">%</span> <span className="t-headline text-text-2">{c.status}</span>
        </p>
        {c.departure && <p className="t-subhead max-w-[40ch] text-text-2">{c.departure}</p>}
      </div>
      <FacePicker face="clock" />
    </Frame>
  );
}

/**
 * E2 (work order 9): the 3D garage face. The car alone on a dark floor, turning slowly while the camera drifts between a few viewpoints (it never stays on one
 * for long, which also spares the screen). Only the time, the battery and the range sit on top, small. It dims like the other faces. With 3D unavailable it
 * says so in one line.
 */
export function Garage3DFace({ c }: { c: Common }) {
  return (
    <Frame c={c} className="relative min-h-dvh overflow-hidden bg-[#07080b]">
      <div className="absolute inset-0">
        <Turntable drift={c.motion} controls={false} />
      </div>
      <Leave />
      <div className="pointer-events-none absolute top-[calc(24px+env(safe-area-inset-top))] left-6 text-white/90" style={{ transform: `translate(${c.drift.x}px, ${c.drift.y}px)`, transition: c.motion ? "transform 4s ease" : undefined }}>
        <p className="figure text-5xl font-semibold tracking-tight">{c.clock}</p>
        <p className="t-subhead mt-1 text-white/70">
          {c.battery == null ? "–" : Math.round(c.battery)}% · {c.range == null ? "–" : `${Math.round(c.range)} km`} · {c.status}
        </p>
      </div>
      <FacePicker face="garage3d" />
    </Frame>
  );
}

export function FlipDotFace({ c, hourMinute }: { c: Common; hourMinute: string }) {
  return (
    <Frame c={c} className="relative grid min-h-dvh place-items-center px-4 py-24 sm:px-8">
      <Leave />
      <FlipDotPanel battery={c.battery} range={c.range} clock={hourMinute} note={c.status} />
      <FacePicker face="flipdot" />
    </Frame>
  );
}
