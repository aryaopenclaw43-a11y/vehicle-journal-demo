"use client";

import { useMemo } from "react";

import { useCar } from "@/components/views/use-car";
import { useMotionAllowed } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";
import type { WindData } from "@/server/view-extras";

/** A simple side outline of a Model 3 style sedan, drawn in code (a picture of the shape, not a measured profile). */
const CAR =
  "M70 150 C70 132 92 126 130 120 C165 96 215 78 285 76 C345 76 390 92 418 118 C450 124 480 128 498 140 C506 146 506 152 500 156 L70 156 Z";

/**
 * Wind tunnel (work order 8, item 97): the car in a dark tunnel with fine smoke lines flowing over it. The lines are smooth when the last seven days' fair
 * comparison index is normal or better (100 or less) and curl into turbulence when it is worse (above 105); their speed follows the live speed when driving.
 * It pictures efficiency. It is not an airflow simulation, and the page says so.
 */
export function WindTunnel({ snapshot, data }: { snapshot: CarSnapshot; data: WindData }) {
  const car = useCar(snapshot);
  const motion = useMotionAllowed();
  const index = data.index;
  const turbulence = index == null ? 0 : Math.max(0, Math.min(1, (index - 100) / 25));
  const speed = car.driving && car.speed != null ? Math.max(0.6, Math.min(3, car.speed / 50)) : 1;
  const lines = useMemo(() => Array.from({ length: 9 }, (_, i) => i), []);
  const path = (i: number) => {
    const y = 40 + i * 14;
    const amp = 2 + turbulence * 14;
    const lift = (y < 140 ? (140 - y) * 0.18 : 0) + 14;
    // Over the car the line lifts around the roof, then settles. Turbulence adds a wobble behind the car.
    const wob = (k: number) => (i % 2 ? 1 : -1) * amp * Math.sin(k + i);
    return `M0 ${y} C120 ${y} 160 ${y - lift} 280 ${y - lift} S420 ${y - lift + wob(1)} 520 ${y + wob(2)} S640 ${y + wob(3)} 760 ${y + wob(4)}`;
  };
  const label =
    index == null
      ? "Not enough weather-adjusted drives in the last seven days to judge. The smoke runs smooth."
      : `Last seven days: ${Math.round(index)} on the fair comparison index (100 is normal for the weather, ${data.drives} ${data.drives === 1 ? "drive" : "drives"}). ${index > 105 ? "Worse than normal: the air curls." : "Normal or better: the air flows smooth."}`;
  return (
    <div className="mx-auto grid max-w-3xl gap-2">
      <h2 className="t-serif text-center text-3xl">The wind tunnel</h2>
      <svg
        viewBox="0 0 760 200"
        className="w-full rounded-xl"
        role="img"
        aria-label={label}
        style={{ background: "linear-gradient(#05070b, #0d1118)" }}
      >
        <style>{`@keyframes smoke-flow{to{stroke-dashoffset:-90}}.smoke{stroke-dasharray:18 12;animation:smoke-flow ${(1.4 / speed).toFixed(2)}s linear infinite}html[data-motion="off"] .smoke{animation:none}@media (prefers-reduced-motion: reduce){.smoke{animation:none}}`}</style>
        {lines.map((i) => (
          <path
            key={i}
            d={path(i)}
            fill="none"
            stroke="#9fc4e8"
            strokeOpacity={0.55}
            strokeWidth="1.2"
            className={motion ? "smoke" : undefined}
          />
        ))}
        <g transform="translate(120 -2)">
          <path d={CAR} fill="#1a1f29" stroke="#c9d3e0" strokeWidth="1.5" />
          <circle cx="170" cy="156" r="22" fill="#0b0e14" stroke="#c9d3e0" />
          <circle cx="420" cy="156" r="22" fill="#0b0e14" stroke="#c9d3e0" />
        </g>
        <rect x="0" y="170" width="760" height="30" fill="#080a0f" />
      </svg>
      <p className="t-footnote text-center text-text-2">
        {label} This pictures efficiency; it is not a real airflow simulation.
        {car.driving ? " Speed follows the live speed." : ""}
      </p>
    </div>
  );
}
