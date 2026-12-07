"use client";

import { type CSSProperties, useId } from "react";

import { cn } from "@/lib/cn";

import { levelTone, TONE_VAR } from "./gauges";

/**
 * G4 (14): the battery as a glass capsule. A slow wave sits at the charge level; while charging, tiny bubbles rise. The wave
 * and bubbles are CSS and stop with Background motion off or reduced motion. The level is also given in words by `label`.
 */
export function LiquidGauge({ percent, charging = false, limit, label, size = 56, className }: { percent: number; charging?: boolean; limit?: number | null; label: string; size?: number; className?: string }) {
  const id = useId();
  const p = Math.max(0, Math.min(100, percent));
  const color = TONE_VAR[levelTone(p, charging)];
  const W = 36;
  const H = 72;
  const level = H - 6 - ((H - 12) * p) / 100;
  const limitY = limit != null && limit > 0 && limit < 100 ? H - 6 - ((H - 12) * limit) / 100 : null;
  return (
    <div role="img" aria-label={label} className={cn("relative shrink-0", className)} style={{ width: size * 0.5, height: size } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${H}`} className="size-full overflow-visible" aria-hidden="true">
        <defs>
          <clipPath id={id}>
            <rect x="3" y="3" width={W - 6} height={H - 6} rx="14" />
          </clipPath>
        </defs>
        <rect x="1.5" y="1.5" width={W - 3} height={H - 3} rx="15.5" fill="var(--surface-3)" fillOpacity="0.5" stroke="var(--text)" strokeOpacity="0.4" strokeWidth="1.5" />
        <g clipPath={`url(#${id})`}>
          <g style={{ transform: `translateY(${level}px)`, transition: "transform 900ms var(--ease-out)" }}>
            <path className="liquid-wave" d="M-36 4 Q-27 -1 -18 4 T0 4 T18 4 T36 4 T54 4 T72 4 V80 H-36 Z" fill={color} fillOpacity="0.85" />
            <path className="liquid-wave liquid-wave-b" d="M-36 6 Q-27 1 -18 6 T0 6 T18 6 T36 6 T54 6 T72 6 V80 H-36 Z" fill={color} fillOpacity="0.45" />
            {charging && (
              <g fill="#fff" fillOpacity="0.8">
                <circle className="liquid-bubble" cx="11" cy="52" r="1.6" />
                <circle className="liquid-bubble liquid-bubble-b" cx="21" cy="56" r="1.2" />
                <circle className="liquid-bubble liquid-bubble-c" cx="16" cy="60" r="1.9" />
              </g>
            )}
          </g>
        </g>
        {limitY != null && <line x1="0" x2={W} y1={limitY} y2={limitY} stroke="var(--text)" strokeWidth="1.5" strokeDasharray="3 3" />}
        <path d="M8 9 Q8 6 11 6" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}
