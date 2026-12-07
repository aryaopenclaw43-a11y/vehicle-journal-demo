"use client";

import { useState } from "react";

import Link from "next/link";

import type { Segment } from "@/server/car-history";

const KIND_LABEL: Record<Segment["kind"], string> = { asleep: "Asleep", online: "Awake", offline: "Offline", driving: "Driving", charging: "Charging" };
const COLOR: Record<Segment["kind"], string> = { asleep: "var(--text-3)", online: "var(--info)", offline: "var(--text-3)", driving: "var(--accent)", charging: "var(--good)" };
const W = 960;
const H = 120;
const MID = 70;
const clock = (m: number) => {
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(Math.floor(m % 60)).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
};
// A small repeatable ripple, so the line looks alive but is the same on every load.
const wob = (i: number) => Math.sin(i * 1.7) * 0.6 + Math.sin(i * 0.43 + 1) * 0.4;

/**
 * G5 (18): the car's last 24 hours as a heartbeat line. Flat while asleep, a small ripple while awake, tall beats while
 * driving, a glowing band while charging. It is drawn from the sleep and wake history the Car page already uses. Tap a point
 * to open the Time Machine at that moment.
 */
export function VitalSigns({ day, segments, nowMin }: { day: string; segments: Segment[]; nowMin: number }) {
  const [pick, setPick] = useState<number | null>(null);
  const kindAt = (m: number): Segment["kind"] | null => {
    const hit = segments.filter((s) => m >= s.from && m < s.to);
    return (hit.find((s) => s.kind === "driving") ?? hit.find((s) => s.kind === "charging") ?? hit.find((s) => s.kind === "asleep") ?? hit.find((s) => s.kind === "online") ?? hit[0])?.kind ?? null;
  };
  const step = 5;
  let d = "";
  for (let m = 0; m <= Math.min(1440, nowMin); m += step) {
    const k = kindAt(m);
    const amp = k === "driving" ? 34 : k === "online" ? 7 : k === "charging" ? 12 : k === "offline" ? 0 : 1.2;
    const y = MID - (k === "driving" ? Math.abs(wob(m / step)) * amp : wob(m / step) * amp);
    d += `${m === 0 ? "M" : "L"}${((m / 1440) * W).toFixed(1)} ${y.toFixed(1)} `;
  }
  const charge = segments.filter((s) => s.kind === "charging" && s.from < nowMin);
  const at = pick ?? null;
  const k = at == null ? null : kindAt(at);
  return (
    <div className="grid gap-2">
      <section className="relative" aria-label="The car's day as a heartbeat line">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden="true">
          <line x1="0" x2={W} y1={MID} y2={MID} stroke="var(--separator-strong)" strokeDasharray="2 6" />
          {charge.map((s) => (
            <rect key={s.from} x={(s.from / 1440) * W} width={(Math.min(s.to, nowMin) - s.from) / 1440 * W} y="22" height="96" fill="var(--good)" fillOpacity="0.12" rx="6" />
          ))}
          <path d={d} fill="none" stroke="var(--accent)" strokeOpacity="0.25" strokeWidth="6" strokeLinejoin="round" />
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" />
          {at != null && <line x1={(at / 1440) * W} x2={(at / 1440) * W} y1="8" y2={H - 6} stroke="var(--text)" strokeWidth="1" />}
        </svg>
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.min(1439, Math.floor(nowMin)))}
          step={5}
          value={at ?? Math.floor(nowMin)}
          aria-label="Pick a moment today"
          aria-valuetext={at == null ? "now" : clock(at)}
          onChange={(e) => setPick(Number(e.target.value))}
          className="absolute inset-0 size-full cursor-crosshair opacity-0"
        />
      </section>
      <div className="t-footnote flex flex-wrap items-center justify-between gap-2 text-text-2">
        <span className="flex gap-3">
          <span>12 a.m.</span>
          <span className="hidden sm:inline">6 a.m.</span>
          <span className="hidden sm:inline">Noon</span>
          <span className="hidden sm:inline">6 p.m.</span>
        </span>
        {at != null && k ? (
          <span className="flex items-center gap-2 text-text">
            <span className="size-2 rounded-full" style={{ background: COLOR[k] }} aria-hidden="true" />
            {clock(at)} · {KIND_LABEL[k]}
            <Link href={`/?day=${day}&t=${Math.round(at * 60)}`} className="inline-flex min-h-11 items-center text-champagne">
              Open in the Time Machine
            </Link>
          </span>
        ) : (
          <span>Touch the line to read a moment</span>
        )}
      </div>
    </div>
  );
}
