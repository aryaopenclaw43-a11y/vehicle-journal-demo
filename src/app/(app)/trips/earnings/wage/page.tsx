import type { Metadata } from "next";

import { EmptyState, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { sampleEarn, trueWage } from "@/lib/earn";
import { loadEarn } from "@/server/earn-insights";
import { periodRange } from "@/server/uber";
import { TZ } from "@/server/journal-data";

import { Cash } from "../../../money/_components/cash";
import { DRIVES_SEGMENTS } from "../../../drives/_segments";
import { EarnTabs, WagePeriod } from "../_components/earn-tabs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "True wage" };

const hm = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min`;

export default async function WagePage({ searchParams }: { searchParams: Promise<{ p?: string; preview?: string }> }) {
  const sp = await searchParams;
  const p = sp.p === "month" || sp.p === "year" ? sp.p : "week";
  const range = periodRange(p);
  const sample = sp.preview === "sample";
  const e = sample ? { ...sampleEarn(), elecPerKm: 0.0224, wearPerKm: 0.06 } : await loadEarn({ from: range.from, to: range.to });
  const w = trueWage(e.shifts, e.dayEarnings, e.elecPerKm, e.wearPerKm, TZ);
  const steps = [
    { label: "Earnings and tips", v: w.gross, sign: "" },
    { label: `Electricity for paid km (${Math.round(w.kmPaid + w.kmUnknown)} km)`, v: -w.elecPaid, sign: "−" },
    { label: `Dead km (${Math.round(w.kmDead)} km)`, v: -w.elecDead, sign: "−" },
    { label: `Wear allowance (${(e.wearPerKm * 100).toFixed(0)}¢ a km)`, v: -w.wear, sign: "−" },
  ];
  const scale = Math.max(1, w.gross);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Earnings"
        info={
          <InfoButton title="True hourly wage" changeHref="/settings/trips" changeLabel="Trip settings">
            <p>What is left per hour on shift after the car&apos;s own costs. Start with earnings and tips for your shift days. Take off the electricity for the km driven in shifts at your existing cost per km ({(e.elecPerKm * 100).toFixed(1)}¢), split into paid km and dead km where you entered paid km, then a wear allowance per km (default 6¢, change it in Settings). The rest, divided by hours on shift, is the figure.</p>
            <p>It is an estimate. It never feeds the loan, the jar or the planner, and it ignores insurance, parking, tolls and tax.</p>
          </InfoButton>
        }
        actions={<WagePeriod value={p} />}
      />
      <RouteSegments label="Drives view" items={[...DRIVES_SEGMENTS]} />
      <EarnTabs />
      {sample && <p role="status" className="t-subhead rounded-[12px] bg-warn/14 px-3 py-2">Example data, invented to show the layout. It is not yours and is not saved.</p>}
      {w.shifts === 0 ? (
        <EmptyState>No completed shifts in this {p === "week" ? "week" : p === "month" ? "month" : "year"} yet. This page shows what is left per hour once a shift has ended.</EmptyState>
      ) : (
        <>
          <p className="t-subhead text-text-2">
            {range.label}: from {w.shifts} {w.shifts === 1 ? "shift" : "shifts"}, {hm(w.hours)} on shift.{w.missingPaid > 0 ? ` Paid km are missing for ${w.missingPaid}, so their km count as paid.` : ""} {w.gross <= 0 ? "No earnings are entered for those days." : ""}
          </p>
          <Card title="What is left per hour" subtitle="An estimate">
            <p className="t-large-title figure">{w.perHour == null ? "–" : <Cash v={w.perHour} />}<span className="t-subhead text-text-2"> an hour</span></p>
            <ul className="mt-4 grid gap-2">
              {steps.map((s) => (
                <li key={s.label} className="grid grid-cols-[1fr_auto] items-center gap-2 t-subhead">
                  <span>
                    {s.label}
                    <span aria-hidden className="mt-1 block h-2 rounded-full bg-surface-2">
                      <span className="block h-2 rounded-full" style={{ width: `${Math.min(100, (Math.abs(s.v) / scale) * 100)}%`, background: s.sign ? "var(--warn)" : "var(--good)" }} />
                    </span>
                  </span>
                  <span className="font-medium">{s.sign}<Cash v={Math.abs(s.v)} /></span>
                </li>
              ))}
              <li className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-separator pt-2 t-headline">
                <span>Left</span>
                <span><Cash v={w.left} /></span>
              </li>
            </ul>
          </Card>
          <Card title="Each shift">
            <ul className="grid gap-2 t-subhead">
              {w.per.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <span>{new Date(s.start).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: TZ })} · {hm(s.hours)} · {Math.round(s.km)} km</span>
                  <span className="font-medium">{s.hours > 0 ? <Cash v={s.left / s.hours} /> : "–"} an hour</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
