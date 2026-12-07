"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/kit/card";
import { money } from "@/lib/format";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import type { getMeter } from "@/server/money-instruments";

type Meter = Awaited<ReturnType<typeof getMeter>>;
export function MeterPreview() {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const [meter, setMeter] = useState<Meter | null | undefined>(undefined);
  useEffect(() => {
    if (discreet || hide) return;
    let stopped = false;
    const controller = new AbortController();
    async function load() {
      if (document.hidden) return;
      const result = await fetch("/api/meter", { signal: controller.signal }).then((r) => r.ok ? r.json() as Promise<Meter> : null).catch(() => null);
      if (!stopped) setMeter(result);
    }
    void load();
    const timer = setInterval(() => void load(), 30_000);
    document.addEventListener("visibilitychange", load);
    return () => { stopped = true; controller.abort(); clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, [discreet, hide]);
  return <Card title="The Meter" subtitle="Today’s running estimate">
    {discreet || hide ? <p>Meter figures are hidden.</p> : meter ?
      <p className="t-title-1" data-private>{money(meter.net, true)}</p> : meter === null ? <p>The Meter is unavailable.</p> : <p role="status">Reading local figures…</p>}
    <Link href="/money/instruments?view=meter" className="inline-flex min-h-11 items-center text-champagne">See costs and contributions</Link>
  </Card>;
}
