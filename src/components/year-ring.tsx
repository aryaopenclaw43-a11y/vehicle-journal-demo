"use client";

import { useRef, useState } from "react";

import Link from "next/link";

import type { RingDay } from "@/server/year-ring";

const COLOR: Record<RingDay["kind"], string> = { uber: "var(--accent)", family: "var(--family)", other: "var(--info)", none: "var(--text-3)", nodata: "var(--separator-strong)" };
const KIND: Record<RingDay["kind"], string> = { uber: "Uber", family: "Family", other: "Other drives", none: "No drive", nodata: "No data" };

const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/**
 * G2 (7): the year as a ring of small ticks, one a day. A tick's length is that day's km and its colour is the kind of day.
 * Hover or tap a tick for the date and totals; tap it again to open the Time Machine on that day. The ticks are real buttons
 * (Tab and arrow keys move between them).
 */
export function YearRing({ days, year }: { days: RingDay[]; year: number }) {
  const [pick, setPick] = useState<RingDay | null>(null);
  const ring = useRef<HTMLFieldSetElement>(null);
  const active = Math.max(0, days.findIndex((day) => day.day === pick?.day));
  const max = Math.max(60, ...days.map((d) => d.km));
  const total = days.reduce((s, d) => s + d.km, 0);
  const n = days.length;
  const C = 150;
  return (
    <figure className="m-0 grid justify-items-center gap-2">
      <fieldset ref={ring} className="relative size-[min(78vw,320px)]"><legend className="sr-only">{year} in {n} days, one tick for each</legend>
        <svg viewBox="0 0 300 300" className="absolute inset-0 size-full" aria-hidden="true">
          {days.map((d, i) => {
            const a = (i / n) * Math.PI * 2;
            const len = d.kind === "nodata" || d.kind === "none" ? 5 : 8 + 40 * Math.min(1, d.km / max);
            const r1 = 96;
            return (
              <line
                key={d.day}
                x1={C + r1 * Math.sin(a)}
                y1={C - r1 * Math.cos(a)}
                x2={C + (r1 + len) * Math.sin(a)}
                y2={C - (r1 + len) * Math.cos(a)}
                stroke={COLOR[d.kind]}
                strokeOpacity={d.kind === "nodata" ? 0.6 : d.kind === "none" ? 0.45 : 0.95}
                strokeWidth={pick?.day === d.day ? 3.4 : 1.7}
                strokeLinecap="round"
                strokeDasharray={d.away ? "1.2 2.6" : undefined}
                data-away={d.away ? "" : undefined}
              />
            );
          })}
        </svg>
        {days.map((d, i) => {
          const a = (i / n) * Math.PI * 2;
          const r = 118;
          return (
            <button
              key={d.day}
              type="button"
              data-day-index={i}
              tabIndex={i === active ? 0 : -1}
              onKeyDown={(event) => {
                const targets: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 };
                const target = targets[event.key];
                if (target == null) return;
                event.preventDefault();
                ring.current?.querySelector<HTMLButtonElement>(`[data-day-index="${Math.max(0, Math.min(n - 1, target))}"]`)?.focus();
              }}
              aria-label={`${label(d.day)}: ${KIND[d.kind]}${d.km > 0 ? `, ${Math.round(d.km)} kilometres` : ""}${d.away ? ", marked away" : ""}`}
              onMouseEnter={() => setPick(d)}
              onFocus={() => setPick(d)}
              onClick={() => setPick(d)}
              className="absolute size-3 max-md:[@media(pointer:coarse)]:hidden -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:ring-2 focus-visible:ring-champagne focus-visible:outline-none"
              style={{ left: `${((C + r * Math.sin(a)) / 300) * 100}%`, top: `${((C - r * Math.cos(a)) / 300) * 100}%` }}
            />
          );
        })}
        <div className="absolute inset-[26%] grid place-items-center text-center">
          {pick ? (
            <div>
              <p className="t-footnote text-text-2">{label(pick.day)}{pick.away ? " · away" : ""}</p>
              <p className="t-headline figure">{pick.km > 0 ? `${Math.round(pick.km)} km` : KIND[pick.kind]}</p>
              {pick.drives > 0 && (
                <p className="t-footnote text-text-2">
                  {KIND[pick.kind]} · {pick.drives} {pick.drives === 1 ? "drive" : "drives"}
                </p>
              )}
              {pick.kind !== "nodata" && (
                <Link href={`/?day=${pick.day}`} className="t-footnote mt-1 inline-flex min-h-11 items-center text-champagne">
                  Open that day
                </Link>
              )}
            </div>
          ) : (
            <div>
              <p className="t-title-2 figure">{Math.round(total).toLocaleString("en-CA")} km</p>
              <p className="t-footnote text-text-2">in {year}</p>
            </div>
          )}
        </div>
      </fieldset>
      <label className="flex w-full max-w-xs items-center gap-2 text-sm">
        <span className="shrink-0">Choose a date</span>
        <select
          className="min-h-11 min-w-0 flex-1 rounded-xl border bg-surface-2 px-3"
          value={pick?.day ?? ""}
          onChange={(event) => setPick(days.find((day) => day.day === event.target.value) ?? null)}
        >
          <option value="">Whole year</option>
          {days.map(({ day, kind }) => <option key={day} value={day}>{label(day)}: {KIND[kind]}</option>)}
        </select>
      </label>
      {n > 0 && <div className="flex gap-2">
        <button type="button" className="workspace-action border" disabled={active === 0} onClick={() => setPick(days[active - 1])}>Previous day</button>
        <button type="button" className="workspace-action border" disabled={pick != null && active === n - 1} onClick={() => setPick(days[pick ? active + 1 : 0])}>Next day</button>
      </div>}
      <figcaption className="t-footnote flex flex-wrap justify-center gap-x-3 gap-y-1 text-text-2">
        {(["uber", "family", "other", "none"] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full" style={{ background: COLOR[k] }} aria-hidden="true" />
            {KIND[k]}
          </span>
        ))}
        {days.some((d) => d.away) && <span className="inline-flex items-center gap-1"><span className="inline-block h-2 w-3 border-b-2 border-dotted border-text-2" aria-hidden="true" />Away</span>}
      </figcaption>
    </figure>
  );
}
