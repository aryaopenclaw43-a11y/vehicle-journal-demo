import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { BLOCKS, bestHours, sampleEarn, WEEKDAYS, MIN_SHIFTS } from "@/lib/earn";
import { loadEarn } from "@/server/earn-insights";

import { Cash } from "../../../money/_components/cash";
import { DRIVES_SEGMENTS } from "../../../drives/_segments";
import { EarnTabs } from "../_components/earn-tabs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Best hours" };

const when = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function HoursPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const sample = (await searchParams).preview === "sample";
  const e = sample ? sampleEarn() : await loadEarn();
  const r = bestHours(e.shifts, e.dayEarnings, "UTC");
  const max = Math.max(1, ...r.cells.flat().map((c) => (c.enough && c.perHour ? c.perHour : 0)));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Earnings"
        info={
          <InfoButton title="Best hours">
            <p>Dollars per hour on shift, by weekday and time of day, from your own shifts. You enter earnings by day, not by hour, so a day&apos;s earnings (with tips) are spread evenly over that day&apos;s shift hours, and each cell takes the share that fell in it. That is an estimate.</p>
            <p>A cell needs at least {MIN_SHIFTS} shifts to show a figure; fewer is hatched. Only shifts on days with earnings entered count. Morning 5 to 11, midday 11 to 3, afternoon 3 to 6, evening 6 to 11, late 11 to 5.</p>
          </InfoButton>
        }
      />
      <RouteSegments label="Drives view" items={[...DRIVES_SEGMENTS]} />
      <EarnTabs />
      {sample && <p role="status" className="t-subhead rounded-[12px] bg-warn/14 px-3 py-2">Example data, invented to show the layout. It is not yours and is not saved.</p>}
      <p className="t-subhead text-text-2">
        {r.total === 0 ? "No completed shifts yet. Start and end a shift to begin." : `From ${r.used} of ${r.total} ${r.total === 1 ? "shift" : "shifts"} with earnings entered${e.since ? `, since ${when(e.since)}` : ""}.`}
      </p>
      <Card>
        <p className="t-headline">
          {r.best ? (
            <>
              Your best so far: {WEEKDAYS[r.best.dow]} {BLOCKS[r.best.block].label.toLowerCase()}, about <Cash v={r.best.perHour} cents={false} /> an hour over {r.best.shifts} shifts.
            </>
          ) : (
            `Not enough yet: a cell needs ${MIN_SHIFTS} shifts, and the best one will be named here.`
          )}
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[330px] border-separate border-spacing-1 text-center t-subhead">
            <caption className="sr-only">Dollars per hour on shift by weekday and time block</caption>
            <thead>
              <tr>
                <th className="w-12" />
                {BLOCKS.map((b) => (
                  <th key={b.key} scope="col" className="text-[11px] font-medium text-text-2 sm:text-[13px]">{b.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {WEEKDAYS.map((d, i) => (
                <tr key={d}>
                  <th scope="row" className="t-footnote text-left font-medium text-text-2">{d.slice(0, 3)}</th>
                  {r.cells[i].map((c, j) => (
                    <td
                      key={BLOCKS[j].key}
                      title={c.shifts === 0 ? "No shifts" : c.enough ? `${c.shifts} shifts` : "Not enough yet"}
                      className="h-14 rounded-[10px] border align-middle"
                      style={c.enough && c.perHour ? { background: `color-mix(in srgb, var(--champagne) ${Math.round(18 + (c.perHour / max) * 62)}%, transparent)` } : c.shifts > 0 ? { backgroundImage: "repeating-linear-gradient(135deg, transparent 0 5px, var(--separator-strong) 5px 6px)" } : undefined}
                    >
                      {c.enough && c.perHour != null ? (
                        <>
                          <span className="block font-semibold"><Cash v={c.perHour} cents={false} /></span>
                          <span className="block text-[11px] text-text-2">{c.shifts} shifts</span>
                        </>
                      ) : c.shifts > 0 ? (
                        <span className="block text-[11px] text-text-2">{c.shifts} {c.shifts === 1 ? "shift" : "shifts"}<br />not enough yet</span>
                      ) : (
                        <span aria-hidden className="text-text-3">·</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
