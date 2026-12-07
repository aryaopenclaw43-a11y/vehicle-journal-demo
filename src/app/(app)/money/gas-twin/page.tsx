import type { Metadata } from "next";

import { Fuel } from "lucide-react";

import { EmptyState, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { getGasTwin } from "@/server/gas-twin";

import { Cash } from "../_components/cash";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gas twin" };

const TANK_L = 45;
const monthName = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", year: "2-digit", timeZone: "UTC" });

export default async function GasTwinPage() {
  const g = await getGasTwin().catch(() => null);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Gas twin"
        info={
          <InfoButton title="The gas twin">
            <p>A ghost {g?.car ?? "gas car"} that drove every kilometre you drove. Its fuel is those kilometres at its fuel use ({g?.l100 ?? "?"} L/100 km, set in Settings) and each month&apos;s real gas price. Your side is the electricity the Money page already counts for the same kilometres. The figures are the Money page&apos;s, drawn another way.</p>
            <p>Fill-ups never made assume a {TANK_L} litre tank. That tank size is not a setting; it is only for this count.</p>
          </InfoButton>
        }
      />
      {!g || g.rows.length === 0 ? (
        <EmptyState icon={Fuel}>No months to compare yet.</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            <Card title={`The ${g.car}`} subtitle="Fuel it would have bought" className="bg-[color-mix(in_srgb,var(--surface-1)_85%,#7a6a4a)]">
              <p className="t-large-title figure"><Cash v={g.total.gas} cents={false} /></p>
              <p className="t-subhead mt-1 text-text-2">{Math.round(g.total.litres).toLocaleString("en-CA")} litres never burned</p>
              <p className="t-subhead text-text-2">About {Math.round(g.total.litres / TANK_L)} fill-ups never made</p>
            </Card>
            <Card title="Your Model 3" subtitle="Electricity actually paid">
              <p className="t-large-title figure"><Cash v={g.total.elec} cents={false} /></p>
              <p className="t-subhead mt-1 text-text-2">{Math.round(g.total.km).toLocaleString("en-CA")} km driven</p>
              <p className="t-subhead text-text-2">Difference: <Cash v={g.total.gas - g.total.elec} cents={false} /></p>
            </Card>
          </div>
          <Card title="Month by month" subtitle="Gas car on the left, your car on the right">
            <ul className="grid gap-3">
              {g.rows.map((r) => {
                const max = Math.max(...g.rows.map((x) => Math.max(x.gas, x.elec)), 1);
                return (
                  <li key={r.month} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2 t-subhead">
                    <span className="text-text-2">{monthName(r.month)}</span>
                    <span className="flex justify-end">
                      <span className="sr-only">Gas car: <Cash v={r.gas} cents={false} /></span>
                      <span className="h-4 rounded-l-full bg-warn/70" style={{ width: `${(r.gas / max) * 100}%` }} />
                    </span>
                    <span className="flex">
                      <span className="sr-only">Model 3: <Cash v={r.elec} cents={false} /></span>
                      <span className="h-4 rounded-r-full bg-good/80" style={{ width: `${(r.elec / max) * 100}%` }} />
                    </span>
                    <span />
                    <span className="text-right text-text-2"><Cash v={r.gas} cents={false} /></span>
                    <span className="text-text-2"><Cash v={r.elec} cents={false} /></span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
