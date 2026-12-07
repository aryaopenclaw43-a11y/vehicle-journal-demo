"use client";

import { useEffect, useState } from "react";

import { sunTimes } from "@/lib/sun";

export type DialDrive = { startMin: number; endMin: number; km: number };

const TAU = Math.PI * 2;
const pt = (min: number, r: number) => {
  const a = (min / 1440) * TAU - Math.PI / 2; // midnight at the top, clockwise
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
};
const arc = (a: number, b: number, r: number) => {
  const [x1, y1] = pt(a, r);
  const [x2, y2] = pt(b, r);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${b - a > 720 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;

/** Day dial (work order 8, item 111, first version): the day as a 24-hour clock face. Night is the dark band, daylight the pale arc (real sunrise and sunset), today's drives are gold arcs, a hand shows now. Demo region time. */
export function DayDial({ drives }: { drives: DialDrive[] }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  if (now == null) return <div className="mx-auto aspect-square w-full max-w-md" aria-hidden="true" />;
  const local = (d: Date) => {
    const p = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone: "UTC" }).formatToParts(d);
    return Number(p.find((x) => x.type === "hour")?.value ?? 0) * 60 + Number(p.find((x) => x.type === "minute")?.value ?? 0);
  };
  const sun = sunTimes(new Date(now));
  const rise = sun ? local(sun.sunrise) : 360;
  const set = sun ? local(sun.sunset) : 1080;
  const nowMin = local(new Date(now));
  const [hx, hy] = pt(nowMin, 78);
  return (
    <div className="mx-auto grid max-w-md gap-2">
      <h2 className="t-serif text-center text-3xl">The day</h2>
      <svg viewBox="-100 -100 200 200" className="w-full" role="img" aria-label={`The day as a clock: sunrise ${hm(rise)}, sunset ${hm(set)}, now ${hm(nowMin)}, ${drives.length} drives today`}>
        <circle r="92" fill="#0e1118" stroke="#2a2f3a" />
        <path d={arc(rise, set, 84)} fill="none" stroke="#e9d9a8" strokeWidth="10" strokeLinecap="butt" opacity="0.85" />
        <path d={arc(set, rise + 1440 > 1440 ? 1439.9 : rise, 84)} fill="none" stroke="#1d2640" strokeWidth="10" opacity="0.9" />
        {drives.map((d, i) => (
          <path key={i} d={arc(d.startMin, Math.max(d.endMin, d.startMin + 6), 70)} fill="none" stroke="#d8c29d" strokeWidth="8" strokeLinecap="round">
            <title>{`${hm(d.startMin)} to ${hm(d.endMin)}, ${d.km.toFixed(1)} km`}</title>
          </path>
        ))}
        {[0, 6, 12, 18].map((h) => {
          const [x, y] = pt(h * 60, 96);
          return (
            <text key={h} x={x} y={y + 2} textAnchor="middle" fontSize="7" fill="#9a968e">
              {h}
            </text>
          );
        })}
        <line x1="0" y1="0" x2={hx} y2={hy} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        <circle r="3" fill="#fff" />
      </svg>
      <p className="t-footnote text-center text-text-2">
        Sunrise {hm(rise)} · sunset {hm(set)} · now {hm(nowMin)}. Gold arcs are today&apos;s drives ({drives.length}).
      </p>
    </div>
  );
}
