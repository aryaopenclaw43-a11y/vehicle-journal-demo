import type { Metadata } from "next";
import { cookies } from "next/headers";

import { Card } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { MAX_METERS } from "@/lib/trip-meters";
import { readMeters } from "@/server/trip-meters";

import { MeterButtons, StartForm } from "./forms";

export const metadata: Metadata = { title: "Trip meters" };
export const dynamic = "force-dynamic";

const money = (n: number | null) => (n == null ? "not available" : `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const num = (n: number, digits = 1) => n.toLocaleString("en-CA", { maximumFractionDigits: digits });

export default async function TripMetersPage() {
  if ((await cookies()).get("demo")?.value === "1") {
    return <div className="grid gap-4"><h1 className="t-large-title">Trip meters</h1><Card>Trip meters are hidden in Demo.</Card></div>;
  }
  const meters = await readMeters().catch(() => null);
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Trip meters</h1>
      <p className="t-subhead text-text-2">Up to {MAX_METERS} counters you start and reset, such as “Since new tires” or “Christmas trip”. Each counts distance, energy taken from chargers, estimated energy cost and Uber earnings since it started. Distance and energy count from the exact moment. Cost and earnings count by whole days from the start day, the way the Money page does, and cost is an estimate.</p>
      <DiscreetPanel>
        {meters === null ? <Card>The meters could not be read just now.</Card> : (
          <>
            {meters.length === 0 && <Card><p className="t-subhead text-text-2">No trip meters yet. Start one below.</p></Card>}
            {meters.map((m) => (
              <Card key={m.id} title={m.name} subtitle={`Since ${m.startLabel}`}>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4" data-private>
                  <div><dt className="t-label text-text-2">Distance</dt><dd className="t-title-2 figure">{num(m.km)} km</dd></div>
                  <div><dt className="t-label text-text-2">Energy</dt><dd className="t-title-2 figure">{num(m.kwh)} kWh</dd></div>
                  <div><dt className="t-label text-text-2">Energy cost (estimate)</dt><dd className="t-title-2 figure">{money(m.cost)}</dd></div>
                  <div><dt className="t-label text-text-2">Uber earnings</dt><dd className="t-title-2 figure">{money(m.earned)}</dd></div>
                </dl>
                <div className="mt-4"><MeterButtons id={m.id} name={m.name} /></div>
              </Card>
            ))}
            {meters.length < MAX_METERS && <Card title="Start a meter"><StartForm /></Card>}
          </>
        )}
      </DiscreetPanel>
    </div>
  );
}
