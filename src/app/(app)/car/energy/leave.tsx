"use client";

import { useState } from "react";

import { useFeed } from "@/components/live/feed-status";
import { useCar } from "@/components/views/use-car";
import { parkedForecast, type ParkedSample } from "@/lib/parked-forecast";
import type { CarSnapshot } from "@/server/snapshot";

/**
 * Parked-away forecast (work order 8, item 90, first version): "Leaving the car for N days at about X% will bring you back to about Y%." The loss per day is the
 * hours-weighted average of this car's own recorded parked stretches (the same figures as the parked-drain card). It assumes the car sleeps normally: Sentry mode,
 * cabin overheat protection, a very cold spell or app wake-ups would use more, and none of those are in the number.
 */
export function LeaveCalculator({ snapshot, samples }: { snapshot: CarSnapshot; samples: ParkedSample[] }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const [days, setDays] = useState(7);
  const [temperature, setTemperature] = useState(-10);
  const [anyTemperature, setAnyTemperature] = useState(false);
  const { count, hours, rates } = parkedForecast(samples, anyTemperature ? null : temperature);
  const start = car.battery == null ? null : Math.round(car.battery);
  const returned = (rate: number) => Math.max(0, Math.round((start ?? 0) - days * rate));
  return (
    <div className="grid gap-2 rounded-xl border bg-surface-1 p-3" data-private>
      <label className="grid gap-1 text-sm">
        <span>Leaving the car for {days} {days === 1 ? "day" : "days"}</span>
        <input type="range" min={1} max={30} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Days away" className="min-h-11 w-full accent-[var(--accent)]" />
      </label>
      <label className="grid gap-1 text-sm">
        <span>Expected outside temperature {temperature} °C</span>
        <input type="range" min={-45} max={40} value={temperature} disabled={anyTemperature} onChange={(event) => setTemperature(Number(event.currentTarget.value))} className="min-h-11 w-full accent-champagne" />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={anyTemperature} onChange={(event) => setAnyTemperature(event.currentTarget.checked)} />Use parked records at all temperatures</label>
      {rates ? (
        <p className="t-subhead">{start == null ? "The battery level is unavailable." : `From ${start}%, estimated return charge is ${returned(rates.mean)}% (observed-rate range ${returned(rates.high)}–${returned(rates.low)}%).`}</p>
      ) : <p className="t-subhead text-text-2">The estimate needs five matching stops and at least 48 hours of parked readings.</p>}
      <p className="t-footnote text-text-2">{count} matching {count === 1 ? "stop" : "stops"} · {Math.round(hours)} hours{!anyTemperature && " · within 5 °C at arrival"}. The range uses the middle 80% of observed hourly-weighted loss rates. Sentry and wake activity are unavailable in these records.</p>
    </div>
  );
}
