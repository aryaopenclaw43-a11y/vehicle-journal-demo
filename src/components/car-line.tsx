"use client";

import { useId } from "react";

import { cn } from "@/lib/cn";

export type CarMode = "idle" | "charging" | "driving" | "asleep";

/**
 * Original side-profile line drawing of a sedan: one body line, a glass line, two wheels and a ground line.
 * Drawn for this project; not Tesla artwork. On load the line draws itself, then one soft highlight sweeps the body.
 * By state: charging sends a sage pulse along a cable into the charge port and glows the ground sage; driving slides
 * road dashes under the car; asleep or offline dims the drawing to 35%; the ground turns rose at 10% battery or less.
 */
export function CarLine({ className, ground = "var(--text-3)", mode = "idle" }: { className?: string; ground?: string; mode?: CarMode }) {
  const id = useId();
  const draw = { pathLength: 1, strokeDasharray: 1, style: { animation: "draw 1200ms var(--ease-out) both" } } as const;
  return (
    <svg viewBox="0 22 62 32" role="img" aria-label="Line drawing of the car" className={cn("h-auto w-full overflow-visible", className)}>
      <defs>
        <linearGradient id={`${id}-sheen`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.5" stopColor="white" stopOpacity="0.16" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}-body`}>
          <path d="M8 43 L8 38.5 Q8 36.5 10.5 36 L18 34.5 Q22 28.5 29 27 Q37 25.5 43 27.5 Q49 29.5 52.5 34 L56 35.5 Q58.5 36.5 58.5 39 L58.5 43 Z" />
        </clipPath>
      </defs>

      <g fill="none" stroke="var(--text)" strokeOpacity="0.6" strokeWidth="0.2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: mode === "asleep" ? 0.35 : 1, transition: "opacity 600ms var(--ease-out)" }}>
        <path {...draw} d="M8 43 L8 38.5 Q8 36.5 10.5 36 L18 34.5 Q22 28.5 29 27 Q37 25.5 43 27.5 Q49 29.5 52.5 34 L56 35.5 Q58.5 36.5 58.5 39 L58.5 43" />
        <path {...draw} d="M8 43 L12.5 43 M25.5 43 L41.5 43 M54.5 43 L58.5 43" />
        <path {...draw} d="M22.5 34 Q26 30 31 29.2 L41 29.2 Q46 30.5 49 34 Z" />
        <path {...draw} d="M35.5 29.2 L35.5 34" />
        <circle {...draw} cx="19" cy="43" r="6.5" />
        <circle {...draw} cx="48" cy="43" r="6.5" />
        {/* One soft highlight sweeps across the body after the line has drawn. */}
        <g clipPath={`url(#${id}-body)`}>
          <rect x="6" y="24" width="18" height="20" fill={`url(#${id}-sheen)`} stroke="none" style={{ transformBox: "fill-box", animation: "sweep-x 1400ms 1300ms ease-in-out both" }} />
        </g>
      </g>

      {mode === "charging" && (
        <g fill="none" stroke="var(--good)" strokeWidth="0.3" strokeLinecap="round">
          <path d="M0 47 Q5 47 6 42 L8.2 39.2" strokeOpacity="0.4" />
          <path d="M0 47 Q5 47 6 42 L8.2 39.2" strokeDasharray="2 10" style={{ animation: "cable-pulse 2s linear infinite" }} />
        </g>
      )}

      {mode === "driving" && (
        <g clipPath={`url(#${id}-road)`}>
          <defs>
            <clipPath id={`${id}-road`}>
              <rect x="0" y="50.5" width="62" height="3" />
            </clipPath>
          </defs>
          <path d="M-12 52.2 L74 52.2" fill="none" stroke="var(--text-3)" strokeWidth="0.25" strokeDasharray="5 7" strokeLinecap="round" style={{ animation: "road 2s linear infinite" }} />
        </g>
      )}

      <path
        d="M1 49.6 L61 49.6"
        fill="none"
        stroke={mode === "charging" ? "var(--good)" : ground}
        strokeWidth="0.25"
        strokeLinecap="round"
        strokeOpacity={mode === "asleep" ? 0.35 : 1}
        style={{ filter: mode === "charging" ? "drop-shadow(0 0 0.6px var(--good))" : undefined, transition: "stroke 600ms var(--ease-out)" }}
      />
    </svg>
  );
}
