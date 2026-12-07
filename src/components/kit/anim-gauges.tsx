"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { motionAllowed } from "@/lib/motion-pref";

import { levelTone, TONE_BG, TONE_VAR, type Tone } from "./gauges";

/**
 * Ring gauge: 270° arc, stroke 12, round caps, track surface-3, fill fades from 70% to 100% opacity.
 * A small tick marks the charge limit. Children sit in the middle.
 */
export function RingGauge({
  percent,
  size = 200,
  stroke = 12,
  tone,
  charging = false,
  limit,
  label,
  children,
  className,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  tone?: Tone;
  charging?: boolean;
  limit?: number | null;
  label: string;
  children?: ReactNode;
  className?: string;
}) {
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    // Draws from 0 to the current percent on load (a plain jump when motion is off).
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const t = tone ?? levelTone(percent, charging);
  const c = size / 2;
  const r = (size - stroke) / 2;
  const pt = (deg: number, rad = r) => {
    const a = (deg * Math.PI) / 180;
    return [c + rad * Math.cos(a), c + rad * Math.sin(a)] as const;
  };
  // Start at 135° (bottom left), sweep 270° clockwise to 45° (bottom right).
  const [x0, y0] = pt(135);
  const [x1, y1] = pt(45);
  const d = `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 1 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  const p = Math.min(100, Math.max(0, percent));
  const gid = `ring-${size}-${t}`;
  const tick = limit != null && limit > 0 && limit < 100 ? limit : null;
  return (
    <div
      role="img"
      aria-label={label}
      className={cn("relative grid size-(--s) shrink-0 place-items-center", className)}
      style={{ "--s": `${size}px` } as CSSProperties}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        className="absolute inset-0 overflow-visible"
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor={TONE_VAR[t]} stopOpacity="0.7" />
            <stop offset="1" stopColor={TONE_VAR[t]} stopOpacity="1" />
          </linearGradient>
        </defs>
        <path d={d} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} strokeLinecap="round" pathLength={100} />
        {p > 0 && (
          <path
            d={d}
            fill="none"
            stroke={`url(#${gid})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${drawn || !motionAllowed() ? p : 0} 100`}
            style={{
              transition: "stroke-dasharray var(--dur-draw) var(--ease-out)",
              filter: charging ? "drop-shadow(0 0 6px color-mix(in srgb, var(--good) 45%, transparent))" : undefined,
            }}
          />
        )}
        {charging && p > 8 && (
          <path
            d={d}
            fill="none"
            stroke="white"
            strokeOpacity="0.45"
            strokeWidth={stroke * 0.5}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="6 200"
            style={{ ["--p" as string]: p, animation: "ring-sweep 2.4s ease-in-out infinite" }}
          />
        )}
        {tick != null &&
          (() => {
            const deg = 135 + (270 * tick) / 100;
            const [ax, ay] = pt(deg, r - stroke / 2 - 3);
            const [bx, by] = pt(deg, r + stroke / 2 + 3);
            return <line x1={ax} y1={ay} x2={bx} y2={by} stroke="var(--text)" strokeWidth={2} strokeLinecap="round" />;
          })()}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

/** Progress bar: height 8, radius full, track surface-3. Optional labelled milestones (fractions 0..1). */
export function ProgressBar({
  value,
  tone = "accent",
  milestones,
  label,
  className,
}: {
  value: number;
  tone?: Tone;
  milestones?: { at: number; label?: string }[];
  label: string;
  className?: string;
}) {
  const v = Math.min(1, Math.max(0, value));
  const [seen, setSeen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el || !motionAllowed()) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div className={cn("w-full", className)}>
      <div
        ref={bar}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
        className="relative h-2 w-full rounded-full bg-surface-3"
      >
        <div
          className={cn("progress-fill h-full rounded-full", TONE_BG[tone])}
          style={{ width: `${seen ? v * 100 : 0}%`, transition: "width var(--dur-draw) var(--ease-out)" }}
        />
        {milestones?.map((m) => (
          <span
            key={m.at}
            aria-hidden="true"
            className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-text-3"
            style={{ left: `${m.at * 100}%` }}
          />
        ))}
      </div>
      {milestones?.some((m) => m.label) && (
        <div className="relative mt-1 h-4">
          {milestones.map(
            (m) =>
              m.label && (
                <span
                  key={m.at}
                  className="t-caption absolute -translate-x-1/2 text-text-3"
                  style={{ left: `${m.at * 100}%` }}
                >
                  {m.label}
                </span>
              ),
          )}
        </div>
      )}
    </div>
  );
}

