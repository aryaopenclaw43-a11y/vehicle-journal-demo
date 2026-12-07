import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { groupPay, MIN_SHIFTS } from "@/lib/earn";
import { dayTemps, loadEarn } from "@/server/earn-insights";
import { TZ } from "@/server/journal-data";
import { dayOfMs } from "@/lib/earn";

import { Cash } from "../../../money/_components/cash";
import { DRIVES_SEGMENTS } from "../../../drives/_segments";
import { EarnTabs } from "../_components/earn-tabs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Weather pay" };

export default async function WeatherPayPage() {
  const e = await loadEarn();
  const days = [...new Set(e.shifts.map((s) => dayOfMs(s.start, TZ)))];
  const temps = await dayTemps(days).catch(() => new Map<string, number>());
  const g = groupPay(e.shifts, e.dayEarnings, (d) => (temps.has(d) ? ((temps.get(d) as number) < -20 ? "cold" : "ordinary") : null), TZ);
  const bars = [
    { key: "cold", label: "Very cold (below −20 °C)" },
    { key: "ordinary", label: "Other recorded temperatures" },
  ].map((b) => ({ ...b, d: g.get(b.key) }));
  const ready = bars.every(({ d }) => d && d.shifts >= MIN_SHIFTS && d.hours > 0);
  const peak = Math.max(1, ...bars.map(({ d }) => d && d.hours > 0 ? d.money / d.hours : 0));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Earnings"
        info={
          <InfoButton title="Weather pay">
            <p>Average dollars per shift hour by recorded temperature. A day&apos;s earnings are spread over that day&apos;s shift hours. Both groups need at least {MIN_SHIFTS} shifts for a comparison.</p>
          </InfoButton>
        }
      />
      <RouteSegments label="Drives view" items={[...DRIVES_SEGMENTS]} />
      <EarnTabs />
      <Card title="Pay by temperature" subtitle="Based on your recorded shifts">
        <p className="t-footnote mb-3 text-text-2">Rain and snow are not recorded, so they are left out of this comparison.</p>
        {ready ? (
          <ul className="grid gap-3 t-subhead" data-private>
            {bars.map((b) => (
              <li key={b.key} className="grid grid-cols-[9rem_1fr_auto] items-center gap-2">
                <span>{b.label}</span>
                <span aria-hidden className="h-3 rounded-full bg-surface-2"><span className="block h-3 rounded-full bg-champagne" style={{ width: `${Math.max(0, Math.min(100, (b.d!.money / b.d!.hours / peak) * 100))}%` }} /></span>
                <span><Cash v={b.d!.money / b.d!.hours} cents={false} /> · {b.d!.shifts} shifts</span>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p className="t-subhead text-text-2">Not enough yet. Each bar needs {MIN_SHIFTS} shifts on days with earnings entered.</p>
            <ul className="t-subhead mt-3 grid gap-2">
              {bars.map((b) => (
                <li key={b.key}>
                  <span className="font-medium">{b.label}:</span> {b.d ? `${b.d.shifts} of ${MIN_SHIFTS} shifts` : "0 shifts"}
                  {(b.d?.shifts ?? 0) < MIN_SHIFTS && <span className="text-text-2"> · {MIN_SHIFTS - (b.d?.shifts ?? 0)} more needed</span>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
