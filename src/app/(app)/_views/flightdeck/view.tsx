"use client";

import { useEffect, useState } from "react";

import { useCar } from "@/components/views/use-car";
import { useMotionAllowed } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";
import type { FlightFrame } from "@/server/view-extras";

const arc = (k: number) => {
  const a = (-120 + k * 240) * (Math.PI / 180);
  return [Math.sin(a) * 34, -Math.cos(a) * 34] as const;
};
const POINTS = ["N", "E", "S", "W"];

/**
 * Flight deck (work order 8, item 98): an aircraft-style display. Live while driving (speed and the battery and power gauges). Otherwise it replays the last drive:
 * the horizon tilts with the road's grade (from recorded elevation, not a measured tilt), a speed tape, an elevation tape, a heading rose from the change in position,
 * battery as the fuel gauge and power as the engine gauge. Live elevation is not in the feed, so while driving live the horizon stays level. Replay can be paused, and is
 * a still frame (the last point) with motion off.
 */
export function FlightDeck({
  snapshot,
  replay,
}: {
  snapshot: CarSnapshot;
  replay: { day: string; frames: FlightFrame[] } | null;
}) {
  const car = useCar(snapshot);
  const motion = useMotionAllowed();
  const frames = replay?.frames ?? [];
  const live = car.driving;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (live || !frames.length) return;
    if (!motion) return setIndex(frames.length - 1);
    if (paused) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % frames.length), 500);
    return () => window.clearInterval(id);
  }, [live, frames.length, motion, paused]);
  const frame = !live && frames.length ? frames[Math.min(index, frames.length - 1)] : null;
  const speed = live ? Math.max(0, car.speed ?? 0) : (frame?.speed ?? 0);
  const battery = live ? car.battery : (frame?.battery ?? car.battery);
  const kw = live ? (car.kw ?? 0) : Math.max(0, frame?.kw ?? 0);
  const pitch = frame?.pitch ?? 0;
  const elevation = frame?.elevation ?? null;
  const heading = frame?.heading ?? null;
  const fuel = battery == null ? 0 : Math.max(0, Math.min(1, battery / 100));
  const power = Math.max(0, Math.min(1, kw / 250));
  const tapeMarks = Array.from({ length: 9 }, (_, i) => Math.round(speed / 10) * 10 + (i - 4) * 10).filter(
    (v) => v >= 0,
  );
  const elevMarks =
    elevation == null ? [] : Array.from({ length: 9 }, (_, i) => Math.round(elevation / 5) * 5 + (i - 4) * 5);
  const [fx, fy] = arc(fuel);
  const [px, py] = arc(power);
  const mode = live ? "Live" : frame ? `Replay of the last drive (${replay?.day})` : "No drive to replay";
  const summary = `Flight deck. ${mode}. Speed ${Math.round(speed)} km/h. ${elevation == null ? "No elevation." : `Elevation ${Math.round(elevation)} metres.`} Grade ${pitch.toFixed(1)} degrees. Battery ${battery == null ? "unknown" : `${Math.round(battery)}%`}. Power ${Math.round(kw)} kilowatts.`;
  return (
    <div className="mx-auto grid max-w-3xl gap-2">
      <h2 className="t-serif text-center text-3xl">Flight deck</h2>
      <svg
        viewBox="-170 -90 340 180"
        className="w-full rounded-xl"
        role="img"
        aria-label={summary}
        style={{ background: "#07090d" }}
      >
        <defs>
          <clipPath id="fd-window">
            <rect x="-60" y="-70" width="120" height="140" rx="8" />
          </clipPath>
        </defs>
        <g clipPath="url(#fd-window)">
          <g
            style={{
              transform: `rotate(0deg) translateY(${pitch * 3}px)`,
              transition: motion ? "transform 450ms linear" : "none",
            }}
          >
            <rect x="-90" y="-140" width="180" height="140" fill="#3a78b8" />
            <rect x="-90" y="0" width="180" height="140" fill="#6b4a2a" />
            <line x1="-90" y1="0" x2="90" y2="0" stroke="#fff" strokeWidth="1.2" />
            {[-30, -15, 15, 30].map((y) => (
              <line key={y} x1="-12" y1={y} x2="12" y2={y} stroke="#fff" strokeOpacity="0.6" />
            ))}
          </g>
        </g>
        <path d="M-14 0 H-34 M14 0 H34 M0 -2 V4" stroke="#ffd24a" strokeWidth="2" />
        <rect x="-60" y="-70" width="120" height="140" rx="8" fill="none" stroke="#5b616e" />
        <g transform="translate(-100 0)">
          <rect x="-18" y="-70" width="36" height="140" rx="4" fill="#10141c" stroke="#5b616e" />
          {tapeMarks.map((v) => (
            <g
              key={v}
              transform={`translate(0 ${(speed - v) * 3.2})`}
              style={{ transition: motion ? "transform 400ms linear" : "none" }}
            >
              <line x1="8" y1="0" x2="18" y2="0" stroke="#cfd5df" />
              <text x="4" y="3" textAnchor="end" fontSize="8" fill="#cfd5df">
                {v}
              </text>
            </g>
          ))}
          <rect x="-18" y="-8" width="36" height="16" fill="#000" stroke="#ffd24a" />
          <text y="4" textAnchor="middle" fontSize="10" fill="#ffd24a">
            {Math.round(speed)}
          </text>
          <text y="-74" textAnchor="middle" fontSize="6" fill="#8f96a3">
            km/h
          </text>
        </g>
        <g transform="translate(72 0)">
          <rect x="-4" y="-70" width="30" height="140" rx="4" fill="#10141c" stroke="#5b616e" />
          {elevMarks.map((v) => (
            <g key={v} transform={`translate(0 ${((elevation ?? 0) - v) * 5})`}>
              <line x1="-4" y1="0" x2="6" y2="0" stroke="#cfd5df" />
              <text x="8" y="3" fontSize="7" fill="#cfd5df">
                {v}
              </text>
            </g>
          ))}
          {elevation == null ? (
            <text x="11" y="3" textAnchor="middle" fontSize="6" fill="#8f96a3">
              no elev.
            </text>
          ) : (
            <>
              <rect x="-4" y="-8" width="30" height="16" fill="#000" stroke="#ffd24a" />
              <text x="11" y="4" textAnchor="middle" fontSize="9" fill="#ffd24a">
                {Math.round(elevation)}
              </text>
            </>
          )}
          <text x="11" y="-74" textAnchor="middle" fontSize="6" fill="#8f96a3">
            metres
          </text>
        </g>
        <g transform="translate(0 78)">
          <circle r="10" fill="#10141c" stroke="#5b616e" />
          {heading != null && (
            <line
              x1="0"
              y1="0"
              x2={Math.sin((heading * Math.PI) / 180) * 8}
              y2={-Math.cos((heading * Math.PI) / 180) * 8}
              stroke="#ffd24a"
              strokeWidth="1.6"
            />
          )}
          {POINTS.map((p, i) => (
            <text
              key={p}
              x={Math.sin((i * Math.PI) / 2) * 14}
              y={-Math.cos((i * Math.PI) / 2) * 14 + 2}
              textAnchor="middle"
              fontSize="5"
              fill="#8f96a3"
            >
              {p}
            </text>
          ))}
        </g>
        <g transform="translate(135 -42) scale(0.8)">
          <circle r="38" fill="#10141c" stroke="#5b616e" />
          <path
            d={`M${arc(0)[0]} ${arc(0)[1]} A34 34 0 ${fuel > 0.5 ? 1 : 0} 1 ${fx.toFixed(2)} ${fy.toFixed(2)}`}
            fill="none"
            stroke={fuel < 0.2 ? "#e0584a" : "#5fb88a"}
            strokeWidth="5"
          />
          <text y="3" textAnchor="middle" fontSize="12" fill="#f3ead6">
            {battery == null ? "–" : `${Math.round(battery)}`}
          </text>
          <text y="14" textAnchor="middle" fontSize="6" fill="#8f96a3">
            fuel · battery %
          </text>
        </g>
        <g transform="translate(135 42) scale(0.8)">
          <circle r="38" fill="#10141c" stroke="#5b616e" />
          <path
            d={`M${arc(0)[0]} ${arc(0)[1]} A34 34 0 ${power > 0.5 ? 1 : 0} 1 ${px.toFixed(2)} ${py.toFixed(2)}`}
            fill="none"
            stroke="#d9b46a"
            strokeWidth="5"
          />
          <text y="3" textAnchor="middle" fontSize="12" fill="#f3ead6">
            {Math.round(kw)}
          </text>
          <text y="14" textAnchor="middle" fontSize="6" fill="#8f96a3">
            engine · kW
          </text>
        </g>
      </svg>
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-text-2">
        <span>{mode}.</span>
        {!live && frames.length > 1 && motion ? (
          <button type="button" className="min-h-11 rounded-full border px-4" onClick={() => setPaused((p) => !p)}>
            {paused ? "Play" : "Pause"}
          </button>
        ) : null}
      </div>
      <p className="t-footnote text-center text-text-2">
        The horizon tilts with the road&apos;s grade from recorded elevation; it is not a measured tilt. Live elevation
        is not in the feed, so the horizon is level while driving live.
      </p>
    </div>
  );
}
