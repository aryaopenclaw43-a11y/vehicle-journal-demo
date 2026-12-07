"use client";

import { useFeed } from "@/components/live/feed-status";
import { useCar } from "@/components/views/use-car";
import { useMotionAllowed } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

const polar = (deg: number, r: number) => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r] as const;

function Meter({ label, value, max, unit, shown, motion }: { label: string; value: number | null; max: number; unit: string; shown: string; motion: boolean }) {
  const v = value == null ? 0 : Math.max(0, Math.min(max, value));
  const angle = -50 + (v / max) * 100; // needle sweeps 100 degrees
  const [x, y] = polar(angle, 66);
  return (
    <figure className="grid gap-1">
      <svg viewBox="-100 -90 200 120" className="w-full" role="img" aria-label={`${label}: ${shown}`}>
        <defs>
          <radialGradient id={`lamp-${label}`} cx="50%" cy="85%" r="75%">
            <stop offset="0%" stopColor="#ffd9a0" />
            <stop offset="100%" stopColor="#7a5a2a" />
          </radialGradient>
        </defs>
        <rect x="-96" y="-86" width="192" height="112" rx="10" fill={`url(#lamp-${label})`} stroke="#3b2a12" strokeWidth="3" />
        {Array.from({ length: 11 }, (_, i) => {
          const a = -50 + i * 10;
          const [x1, y1] = polar(a, i % 5 === 0 ? 58 : 62);
          const [x2, y2] = polar(a, 70);
          return <line key={i} x1={x1} y1={y1 + 14} x2={x2} y2={y2 + 14} stroke="#2a1d0c" strokeWidth={i % 5 === 0 ? 2 : 1} />;
        })}
        <text y="-52" textAnchor="middle" fontSize="12" fontFamily="serif" fill="#2a1d0c">
          {label}
        </text>
        <text y="18" x="60" textAnchor="middle" fontSize="8" fill="#2a1d0c">
          {unit}
        </text>
        <g style={{ transform: `translate(0px, 14px) rotate(${angle}deg)`, transition: motion ? "transform 600ms cubic-bezier(.3,1.4,.5,1)" : "none" }}>
          <line x1="0" y1="0" x2="0" y2="-66" stroke="#b3261e" strokeWidth="1.8" strokeLinecap="round" />
        </g>
        <circle cy="14" r="4" fill="#2a1d0c" />
        <text x="-86" y="22" fontSize="0">{x + y}</text>
      </svg>
      <figcaption className="text-center text-sm text-text-2" data-private>
        {shown}
      </figcaption>
    </figure>
  );
}

/**
 * The amplifier (work order 8, item 106, first version): twin needle meters with a warm backlight, like a hi-fi amplifier. Left is the battery percent; right is
 * the live power: charging kW while plugged in, speed while driving, otherwise zero. The needles settle with a small overshoot (still with motion off).
 * Not built: the glowing valves and the VU peak hold.
 */
export function AmplifierView({ snapshot }: { snapshot: CarSnapshot }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const motion = useMotionAllowed();
  const right = car.charging ? { v: car.kw, max: 250, unit: "kW", label: "Charging power" } : car.driving ? { v: car.speed, max: 200, unit: "km/h", label: "Speed" } : { v: 0, max: 200, unit: "km/h", label: "Speed" };
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3 rounded-2xl border border-amber-950 bg-gradient-to-b from-stone-900 to-black p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Meter label="Battery" value={car.battery} max={100} unit="%" shown={car.battery == null ? "no reading" : `${Math.round(car.battery)}%`} motion={motion} />
        <Meter label={right.label} value={right.v} max={right.max} unit={right.unit} shown={right.v == null ? "no reading" : `${Math.round(right.v)} ${right.unit}`} motion={motion} />
      </div>
      <p className="t-footnote text-center text-text-3">{reachable ? "Live values." : "Saved values (the car is not reporting live)."}</p>
    </div>
  );
}
