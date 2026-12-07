"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type PointerEvent, useEffect, useRef, useState } from "react";

import { useMotionAllowed } from "@/lib/motion-pref";

type Day = { day: string; km: number; temp: number | null; uber: boolean; kwh: number | null };

export function YearLandscape({ years, year, days, currentDay }: { years: string[]; year: string; days: Day[]; currentDay: string }) {
  const [index, setIndex] = useState(() => days.findLastIndex((day) => day.km > 0 || day.kwh !== null));
  const [flying, setFlying] = useState(false);
  const router = useRouter();
  const gesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const tappedDay = useRef<string | null>(null);
  const motion = useMotionAllowed();
  const lastDay = days.findLastIndex(({ day }) => day <= currentDay);
  useEffect(() => {
    if (!motion || !flying || index >= lastDay) return;
    const timer = window.setTimeout(() => setIndex(index + 1), 105);
    return () => window.clearTimeout(timer);
  }, [flying, index, lastDay, motion]);
  if (!days.length) return <p className="text-text-2">No recorded drives or charges yet.</p>;
  const maxKm = Math.max(1, ...days.map((day) => day.km));
  const maxCharge = Math.max(1, ...days.map((day) => day.kwh ?? 0));
  const selected = days[Math.max(0, index)];
  const playing = motion && flying && index < lastDay;
  const choose = (next: number) => {
    tappedDay.current = null;
    setFlying(false);
    setIndex(next);
  };
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.min(days.length - 1, Math.max(0, Math.floor(days.length * (event.clientX - rect.left) / rect.width)));
  };
  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || gesture.current) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    setFlying(false);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6) drag.moved = true;
    if (drag.moved) choose(point(event));
  }
  function finish(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current;
    if (drag?.id !== event.pointerId) return;
    gesture.current = null;
    if (event.type === "pointercancel" || drag.moved) return;
    const next = point(event);
    const day = days[next].day;
    if (day === tappedDay.current && day <= currentDay) {
      tappedDay.current = null;
      router.push(`/?day=${day}`);
      return;
    }
    choose(next);
    tappedDay.current = day;
  }
  const label = new Date(`${selected.day}T12:00:00Z`).toLocaleDateString("en-CA", {
    month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  });
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-3">
      <h2 className="t-serif text-3xl">The year as a landscape</h2>
      <form action="/" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="view" value="landscape" />
        <label className="grid gap-1 text-sm">Recorded year
          <select name="landscapeYear" defaultValue={year} className="min-h-11 rounded-lg border bg-surface-1 px-3">
            {years.map((choice) => <option key={choice}>{choice}</option>)}
          </select>
        </label>
        <button type="submit" className="min-h-11 rounded-lg border px-3 text-sm">Show year</button>
      </form>
      <p className="text-sm text-text-2">Ridge height shows kilometres driven. Blue is colder, amber is warmer, grey means no temperature, and gold marks drives tagged Uber. The green band shows charging energy added. Select a ridge again to open its day.</p>
      <svg viewBox={`0 0 ${days.length} 190`} className="w-full touch-pan-y rounded-2xl border bg-[#131a29]" role="img" aria-label="Daily driving and charging across the selected year"
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}>
        <image href="/views/covers/harvest-800.webp" width={days.length} height="190" preserveAspectRatio="xMidYMid slice" opacity="0.23" />
        {days.map((day, i) => {
          const ridge = day.km / maxKm * 123;
          const hue = day.temp === null ? null : Math.min(215, Math.max(34, 131 - day.temp * 3));
          const fill = hue === null ? "#b9bfc9" : `hsl(${hue} 70% 67%)`;
          return (
            <g key={day.day}>
              {ridge > 0 && <path d={`M${i} 146L${i + 0.5} ${146 - ridge}L${i + 1} 146Z`} fill={fill} />}
              {day.uber && <circle cx={i + 0.5} cy={144 - ridge} r="1.2" fill="#ffdc65" />}
              {day.kwh != null && <rect x={i} y="151" width="1" height={Math.max(1, day.kwh / maxCharge * 30)} fill="#6fe2ad" />}
            </g>
          );
        })}
        <line x1={Math.max(0, index) + 0.5} x2={Math.max(0, index) + 0.5} y1="10" y2="185" stroke="#fff" strokeWidth="0.65" />
      </svg>
      <label className="grid gap-1">
        <span className="text-sm font-medium">Explore a day</span>
        <input type="range" min={0} max={days.length - 1} value={Math.max(0, index)} aria-valuetext={label} onChange={(event) => choose(Number(event.currentTarget.value))} className="min-h-11 w-full accent-champagne" />
      </label>
      {motion && lastDay > 0 && <button type="button" aria-pressed={playing} onClick={() => {
        if (playing) { setFlying(false); return; }
        tappedDay.current = null;
        if (index < 0 || index >= lastDay) setIndex(Math.max(0, days.findIndex((day) => day.km > 0 || day.kwh !== null)));
        setFlying(true);
      }} className="min-h-11 justify-self-start rounded-lg border px-3 text-sm">{playing ? "Pause year flyover" : "Play year flyover"}</button>}
      <div className="rounded-xl border bg-surface-1 p-3">
        <p className="font-semibold">{label}</p>
        <p className="text-sm text-text-2">
          {selected.km > 0 ? `${Math.round(selected.km)} km` : "No recorded driving"}
          {selected.temp !== null && ` · ${Math.round(selected.temp)} °C average drive temperature`}
          {selected.uber && " · Uber-tagged driving"}
          {selected.kwh !== null && ` · ${selected.kwh.toFixed(1)} kWh added`}
        </p>
        {selected.day <= currentDay && <Link href={`/?day=${selected.day}`} className="inline-flex min-h-11 items-center text-champagne underline">Open in Time Machine</Link>}
      </div>
    </div>
  );
}
