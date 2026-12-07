"use client";

import { useEffect, useState } from "react";

import { useCar } from "@/components/views/use-car";
import { sunTimes } from "@/lib/sun";
import type { CarSnapshot } from "@/server/snapshot";
import type { AstroData } from "@/server/view-extras";

const TAU = Math.PI * 2;
/** Angle in radians for a fraction of a turn, 0 at the top, clockwise. */
const at = (f: number, r: number) => [Math.sin(f * TAU) * r, -Math.cos(f * TAU) * r] as const;
const SYNODIC = 29.530588853;

/** Moon age as a fraction of the cycle, 0 = new, 0.5 = full. Computed locally from the date (accurate to about a day). */
export function moonPhase(at: Date): number {
  const jd = at.getTime() / 86_400_000 + 2440587.5;
  return ((((jd - 2451550.1) / SYNODIC) % 1) + 1) % 1;
}

function Dial({
  cx,
  cy,
  r,
  label,
  value,
  fill,
  text,
}: {
  cx: number;
  cy: number;
  r: number;
  label: string;
  value: number | null;
  fill: string;
  text: string;
}) {
  const k = value == null ? 0 : Math.max(0, Math.min(1, value));
  const [x, y] = at(k, r - 4);
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle r={r} fill="#10141c" stroke="#3a3f4b" />
      {value != null && (
        <path
          d={`M0 0 L0 ${-(r - 4)} A${r - 4} ${r - 4} 0 ${k > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`}
          fill={fill}
          opacity="0.35"
        />
      )}
      <line
        x1="0"
        y1="0"
        x2={x}
        y2={y}
        stroke={value == null ? "#555" : "#f3ead6"}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle r="1.8" fill="#f3ead6" />
      <text y={r + 9} textAnchor="middle" fontSize="6" fill="#b9b4a8">
        {label}
      </text>
      <text y={r + 16} textAnchor="middle" fontSize="5.5" fill="#8f8a80">
        {text}
      </text>
    </g>
  );
}

const SEASONS = ["winter", "spring", "summer", "autumn"] as const;

/**
 * Astronomical clock (work order 8, item 101): the outer ring is the day with the sun and moon at their real positions (sunrise and sunset from the date,
 * moon phase computed locally); the inner dials are the car's own cycles: charge level, days to the loan payment and insurance (out of 60), distance to the
 * next service (out of its 5,000 km), and the season. A dial with no data stays at zero and says so. The hands move once a minute.
 */
export function AstroClock({ snapshot, data }: { snapshot: CarSnapshot; data: AstroData }) {
  const car = useCar(snapshot);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (now == null) return <div className="mx-auto aspect-square w-full max-w-xl" aria-hidden="true" />;
  const date = new Date(now);
  const mins =
    Number(
      new Intl.DateTimeFormat("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: "UTC" }).format(
        date,
      ),
    ) *
      60 +
    Number(new Intl.DateTimeFormat("en-CA", { minute: "numeric", timeZone: "UTC" }).format(date));
  const dayFrac = mins / 1440;
  const sun = sunTimes(date);
  const toFrac = (d: Date) => {
    const m =
      Number(
        new Intl.DateTimeFormat("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: "UTC" }).format(d),
      ) *
        60 +
      Number(new Intl.DateTimeFormat("en-CA", { minute: "numeric", timeZone: "UTC" }).format(d));
    return m / 1440;
  };
  const rise = sun ? toFrac(sun.sunrise) : 0.25;
  const set = sun ? toFrac(sun.sunset) : 0.75;
  // The sun sits at its hour on the ring; the moon sits opposite the sun, shifted by its age (a new moon rises with the sun, a full moon opposite it).
  const phase = moonPhase(date);
  const sunPos = dayFrac;
  const moonPos = (dayFrac + 0.5 - phase + 1) % 1;
  const [sx, sy] = at(sunPos, 84);
  const [mx, my] = at(moonPos, 84);
  const ring = (a: number, b: number, r: number) => {
    const [x1, y1] = at(a, r);
    const [x2, y2] = at(b, r);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${(b - a + 1) % 1 > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const season = SEASONS.indexOf(data.season);
  const lit = (1 - Math.cos(phase * TAU)) / 2;
  const hh = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  const battery = car.battery;
  const summary = `Astronomical clock at ${hh}. Battery ${battery == null ? "unknown" : `${Math.round(battery)}%`}. Loan payment ${data.loanDays == null ? "not scheduled" : `in ${data.loanDays} days`}. Insurance ${data.insuranceDays == null ? "not scheduled" : `in ${data.insuranceDays} days`}. ${data.serviceKm == null ? "No service distance recorded" : `${data.serviceKm} km to ${data.serviceLabel ?? "service"}`}. Season ${data.season}. Moon ${Math.round(lit * 100)}% lit.`;
  return (
    <div className="mx-auto grid max-w-xl gap-2">
      <h2 className="t-serif text-center text-3xl">The astronomical clock</h2>
      <svg viewBox="-100 -100 200 200" className="w-full" role="img" aria-label={summary}>
        <circle r="96" fill="#0b0e14" stroke="#4a4f5c" />
        <path d={ring(rise, set, 84)} fill="none" stroke="#d9c58f" strokeWidth="9" opacity="0.8" />
        <path d={ring(set, rise, 84)} fill="none" stroke="#1b2442" strokeWidth="9" />
        {[0, 6, 12, 18].map((h) => {
          const [x, y] = at(h / 24, 93);
          return (
            <text key={h} x={x} y={y + 2} textAnchor="middle" fontSize="5.5" fill="#9a968e">
              {h}
            </text>
          );
        })}
        <circle cx={sx} cy={sy} r="5" fill="#ffd27a" stroke="#8a5a10" />
        <g transform={`translate(${mx} ${my})`}>
          <circle r="4.6" fill="#2b3040" stroke="#cfd8ff" />
          <circle r="4.6" fill="#cfd8ff" opacity={0.15 + 0.85 * lit} />
        </g>
        <Dial
          cx={-34}
          cy={-40}
          r={19}
          label="Charge"
          value={battery == null ? null : battery / 100}
          fill="#5fb88a"
          text={battery == null ? "no reading" : `${Math.round(battery)}%`}
        />
        <Dial
          cx={34}
          cy={-40}
          r={19}
          label="Loan payment"
          value={data.loanDays == null ? null : data.loanDays / 60}
          fill="#d9b46a"
          text={data.loanDays == null ? "none set" : `${data.loanDays} days`}
        />
        <Dial
          cx={-34}
          cy={30}
          r={19}
          label="Insurance"
          value={data.insuranceDays == null ? null : data.insuranceDays / 60}
          fill="#6aa6d9"
          text={data.insuranceDays == null ? "none set" : `${data.insuranceDays} days`}
        />
        <Dial
          cx={34}
          cy={30}
          r={19}
          label="Service"
          value={data.serviceKm == null ? null : data.serviceKm / 5000}
          fill="#c8785a"
          text={data.serviceKm == null ? "none recorded" : `${data.serviceKm} km`}
        />
        <g>
          {SEASONS.map((s, i) => {
            const [x, y] = at((i + 0.5) / 4, 7);
            return <circle key={s} cx={x} cy={y} r="2.6" fill={i === season ? "#f3ead6" : "#2f3440"} />;
          })}
          <text y="2" textAnchor="middle" fontSize="4.5" fill="#b9b4a8">
            {data.season}
          </text>
        </g>
      </svg>
      <p className="t-footnote text-center text-text-2">
        Now {hh}. Gold ring is daylight, the sun and moon sit at their real hours; the moon is {Math.round(lit * 100)}%
        lit (computed from the date). Dials: charge, days to the loan payment and insurance (out of 60), distance to the
        next service (out of 5,000 km).
        {car.live ? "" : " Battery is the last saved reading."}
      </p>
    </div>
  );
}
