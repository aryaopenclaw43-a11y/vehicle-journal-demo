import type { Metadata } from "next";

import { Clock } from "lucide-react";

import { EmptyState, InfoButton, Stat } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { km, longDate } from "@/lib/format";
import { getBattery } from "@/server/battery";
import { today } from "@/server/journal-data";

import { PaceCalculator } from "./_components/pace-calculator";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pace" };

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function PacePage() {
  const b = await getBattery();
  // Months with at least 15 days of data; shorter ones scale up too much.
  const months = b.pace.months.filter((m) => m.km > 0 && m.days >= 15);
  const best = [...months].sort((a, z) => z.perMonth - a.perMonth)[0];
  const worst = [...months].sort((a, z) => a.perMonth - z.perMonth)[0];

  const markers = [
    { km: 50_000, label: "50k" },
    { km: 100_000, label: "100k" },
    { km: b.warranty.km, label: "160k warranty" },
    { km: 200_000, label: "200k" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pace"
        sub={`You're at ${km(b.odometer)} km`}
        info={
          <InfoButton title="Pace">
            <p>When will the car reach a number? Pick a target and a pace.</p>
            <p>Your real pace counts every km on the odometer in the last 3 months, including the weeks TeslaMate was offline. Offline months are spread evenly over their days.</p>
          </InfoButton>
        }
      />

      <PaceCalculator odometer={b.odometer} defaultPace={b.pace.perMonth} today={today()} markers={markers} />

      <section aria-labelledby="facts" className="flex flex-col gap-3">
        <h2 id="facts" className="t-title-2">
          Your months and milestones
        </h2>
        <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
          <Stat label="Best month" value={best ? km(best.perMonth) : "–"} unit={best ? "km" : undefined} note={best ? monthNote(best) : undefined} />
          <Stat label="Quietest month" value={worst ? km(worst.perMonth) : "–"} unit={worst ? "km" : undefined} note={worst ? monthNote(worst) : undefined} />
          <Stat label="Warranty ends" value={longDate(b.warranty.end.date)} note={b.warranty.end.reason === "km" ? `at ${km(b.warranty.km)} km` : `after ${b.warranty.years} years`} />
          {b.to80 ? (
            <Stat label="Battery at 80%" value={km(b.to80.km)} unit="km" note={b.to80.date ? `around ${longDate(b.to80.date)}` : undefined} />
          ) : (
            <div className="rounded-[20px] border bg-surface-1 p-4 shadow-[var(--card-highlight)]">
              <p className="t-subhead text-text-2">Battery at 80%</p>
              <EmptyState icon={Clock} className="px-0 py-3">
                Not projected yet. Needs a measurable drop in health first.
              </EmptyState>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function monthNote(m: { month: string; partial: boolean; estimated: boolean }) {
  const extra = [m.partial ? "scaled to a full month" : "", m.estimated ? "mostly odometer while offline" : ""].filter(Boolean);
  return `${monthName(m.month)}${extra.length ? `, ${extra.join(", ")}` : ""}`;
}
