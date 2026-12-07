"use client";

import { useState } from "react";

import { Btn, InfoButton, KSlider, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";

const MIN_T = 10_000;
const MAX_T = 300_000;
const MIN_P = 500;
const MAX_P = 6_000;

const fmt = (n: number) => Math.round(n).toLocaleString("en-CA");

type Marker = { km: number; label: string };

export function PaceCalculator({ odometer, defaultPace, today, markers }: { odometer: number; defaultPace: number; today: string; markers: Marker[] }) {
  const [target, setTarget] = useState(160_000);
  const [pace, setPace] = useState(Math.min(MAX_P, Math.max(MIN_P, Math.round(defaultPace / 5) * 5)));

  const left = target - odometer;
  const months = left > 0 && pace > 0 ? left / pace : 0;
  const when = new Date(Date.parse(`${today}T12:00:00Z`) + months * 30.4375 * 86_400_000).toLocaleDateString("en-CA", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const real = Math.round(defaultPace / 5) * 5;
  const progress = Math.min(1, Math.max(0, odometer / target));

  return (
    <div className="flex flex-col gap-4">
      {/* Result first, so it stays in view while you drag. */}
      <Card variant="hero" aria-live="polite" info={<InfoButton title="How the date is worked out"><p>Km to go divided by km a month. Your real pace counts every km on the odometer in the last 3 months, including weeks TeslaMate was offline.</p></InfoButton>}>
        {left <= 0 ? (
          <p className="t-title-1">Already passed. You're at {fmt(odometer)} km.</p>
        ) : (
          <>
            <p className="t-footnote text-text-2">Reached in</p>
            <p className="t-display figure">
              {months < 24 ? Math.round(months) : (months / 12).toFixed(1)}
              <span className="unit ml-1.5">{months < 24 ? "months" : "years"}</span>
            </p>
            <p className="t-title-2 mt-1">Around {when}</p>
            <div className="mt-5" role="img" aria-label={`${fmt(odometer)} of ${fmt(target)} km`}>
              <div className="relative h-1.5 rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-champagne transition-[width] duration-[var(--dur-base)]" style={{ width: `${progress * 100}%` }} />
              </div>
              <div className="t-caption mt-1.5 flex justify-between text-text-3 tabular-nums">
                <span>Today · {fmt(odometer)} km</span>
                <span>{fmt(target)} km</span>
              </div>
            </div>
            <p className="t-footnote mt-3 text-text-2">
              {fmt(left)} km to go, that's {(months / 12).toFixed(1)} years.
            </p>
          </>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card title="Target">
          <p className="t-title-1 figure">
            {fmt(target)}
            <span className="unit ml-1">km</span>
          </p>
          <KSlider
            label="Target in km"
            value={target}
            onChange={setTarget}
            min={MIN_T}
            max={MAX_T}
            step={5_000}
            presets={markers.map((m) => ({ label: m.label, value: Math.round(Math.min(MAX_T, Math.max(MIN_T, m.km)) / 5_000) * 5_000 }))}
          />
        </Card>

        <Card title="Pace">
          <p className="t-title-1 figure">
            {fmt(pace)}
            <span className="unit ml-1">km a month</span>
          </p>
          <KSlider label="Pace in km a month" value={pace} onChange={setPace} min={MIN_P} max={MAX_P} step={5} />
          <Btn className="mt-2" onClick={() => setPace(real)}>
            Use my real pace ({fmt(defaultPace)} km a month)
          </Btn>
        </Card>
      </div>
    </div>
  );
}

export { Stat };
