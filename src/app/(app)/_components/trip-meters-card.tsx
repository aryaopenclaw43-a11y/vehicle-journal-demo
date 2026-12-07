"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Card } from "@/components/kit/card";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import type { MeterReading } from "@/server/trip-meters";

const money = (n: number | null) => (n == null ? "–" : `$${n.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`);
const num = (n: number) => n.toLocaleString("en-CA", { maximumFractionDigits: 0 });

/** Home card (hidden at first): each trip meter's distance, energy, estimated cost and earnings since its start. */
export function TripMetersCard() {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const [meters, setMeters] = useState<MeterReading[] | null | undefined>(undefined);
  useEffect(() => {
    if (discreet) return;
    let stopped = false;
    const controller = new AbortController();
    void fetch("/api/trip-meters", { signal: controller.signal }).then((r) => (r.ok ? (r.json() as Promise<MeterReading[] | null>) : null)).catch(() => null).then((result) => { if (!stopped) setMeters(result); });
    return () => { stopped = true; controller.abort(); };
  }, [discreet]);
  return (
    <Card title="Trip meters" subtitle="Since you started each one">
      {discreet ? <p>Trip meters are hidden.</p> : meters === undefined ? <p role="status">Reading local figures…</p> : meters === null ? <p>Trip meters are unavailable.</p> : meters.length === 0 ? <p className="t-subhead text-text-2">No trip meters yet.</p> : (
        <ul className="grid gap-3" data-private>
          {meters.map((m) => (
            <li key={m.id}>
              <p className="t-headline">{m.name}</p>
              <p className="t-subhead text-text-2">{num(m.km)} km · {num(m.kwh)} kWh{hide ? "" : ` · ${money(m.cost)} energy · ${money(m.earned)} earned`}</p>
            </li>
          ))}
        </ul>
      )}
      <Link href="/settings/trip-meters" className="inline-flex min-h-11 items-center text-champagne">Start or reset a meter</Link>
    </Card>
  );
}
