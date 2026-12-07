"use client";

import { useEffect, useState } from "react";

import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";

type Facts = {
  battery: number | null;
  range: number | null;
  outside: number | null;
  at: string | null;
  loanDays: number | null;
  shiftSince: string | null;
};

/**
 * Panorama strip (work order 8, item 136, a Touch): one thin band under the top bar with the key facts in a row. It shows the last saved readings
 * (labelled "saved"), so it never claims the car is awake. Hidden in Privacy and Demo, and never in the way of a tap.
 */
export function PanoramaStrip() {
  const discreet = useDiscreet();
  const hideAmounts = useHideAmounts();
  const [facts, setFacts] = useState<Facts | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch("/api/panorama", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((f: Facts | null) => live && setFacts(f))
        .catch(() => undefined);
    void load();
    const a = window.setInterval(load, 120_000);
    const b = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      live = false;
      window.clearInterval(a);
      window.clearInterval(b);
    };
  }, []);
  if (!facts || discreet) return null;
  const items: [string, string][] = [];
  if (facts.battery != null) items.push(["Battery", `${Math.round(facts.battery)}%`]);
  if (facts.range != null) items.push(["Range", `${Math.round(facts.range)} km`]);
  if (facts.outside != null) items.push(["Outside", `${Math.round(facts.outside)} °C`]);
  if (facts.loanDays != null && !hideAmounts)
    items.push(["Next payment", facts.loanDays <= 0 ? "today" : `in ${facts.loanDays} d`]);
  if (facts.shiftSince) {
    const m = Math.max(0, Math.round((now - new Date(facts.shiftSince).getTime()) / 60_000));
    items.push(["Shift", `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m`]);
  }
  if (!items.length) return null;
  return (
    <section aria-label="Key facts, last saved" className="panorama-strip" data-private>
      <dl className="flex flex-wrap items-baseline justify-center gap-x-5 gap-y-0.5 px-3 py-1 text-xs">
        {items.map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <dt className="text-text-2">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
        {facts.at ? <div className="text-text-2">saved {facts.at}</div> : null}
      </dl>
    </section>
  );
}
