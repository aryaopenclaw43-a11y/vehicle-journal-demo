import { cookies } from "next/headers";

import { Card } from "@/components/kit/card";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { BLOCKS, bestHours, WEEKDAYS } from "@/lib/earn";
import { money } from "@/lib/format";
import { offsetDay } from "@/lib/timeline";
import { getTomorrowPlan } from "@/server/car-plan";
import { loadEarn } from "@/server/earn-insights";
import { currentFigures, figures } from "@/server/figures/registry";
import { TZ, today } from "@/server/journal-data";

import { EarnerAmount } from "./rate";

export default async function GamePlanPage() {
  if ((await cookies()).get("demo")?.value === "1") return <p>Game plans are hidden in Demo.</p>;
  const data = await loadEarn().catch(() => null);
  const basis = data ? bestHours(data.shifts, data.dayEarnings, TZ) : null;
  const day = offsetDay(today(), 1);
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  const candidate = basis?.cells[dow]
    .map((cell, index) => ({ cell, block: BLOCKS[index] }))
    .filter(({ cell }) => cell.enough && cell.perHour != null)
    .sort((a, b) => (b.cell.perHour ?? 0) - (a.cell.perHour ?? 0))[0];
  // Battery for the window: this car's own shift km per hour times the window's hours, against rated range per percent. An estimate.
  const shiftHours = data ? data.shifts.reduce((a, x) => a + (x.end - x.start) / 3_600_000, 0) : 0;
  const shiftKm = data ? data.shifts.reduce((a, x) => a + x.km, 0) : 0;
  const read =
    candidate && shiftHours >= 3
      ? await currentFigures(figures.filter((f) => f.id === "battery.level" || f.id === "battery.range")).catch(
          () => [],
        )
      : [];
  const level = Number(read.find((f) => f.id === "battery.level")?.value);
  const rated = Number(read.find((f) => f.id === "battery.range")?.value);
  const windowHours = candidate ? candidate.block.to - candidate.block.from : 0;
  const needKm = shiftHours >= 3 ? (shiftKm / shiftHours) * windowHours : null;
  const needPct = needKm != null && level > 0 && rated > 0 ? Math.ceil((needKm / ((rated / level) * 1)) * 1) : null;
  const preparation = candidate ? await getTomorrowPlan().catch(() => null) : null;
  return (
    <div className="grid gap-4">
      <PageHeader title="Shift game plan" sub={`Tomorrow · ${WEEKDAYS[dow]}`} />
      <DiscreetPanel>
        <Card title="Past shifts in this time window">
          {!basis ? (
            <p>The shift log could not be read.</p>
          ) : candidate ? (
            <>
              <p>
                {candidate.block.label} · {String(candidate.block.from).padStart(2, "0")}:00–
                {String(candidate.block.to).padStart(2, "0")}:00 Demo region
              </p>
              <EarnerAmount value={money(candidate.cell.perHour ?? 0, true)} count={candidate.cell.shifts} />
              <p className="text-sm text-text-2">
                Daily entered earnings and tips are spread over recorded shift hours.
              </p>
            </>
          ) : (
            <p>
              Not enough yet. A comparable window needs three completed shifts on this weekday with earnings entered.
            </p>
          )}
        </Card>
        {needKm != null && needPct != null && Number.isFinite(level) && (
          <Card title="Battery for this window">
            <p>
              You would need about {needPct}% battery (about {Math.round(needKm)} km); you have {Math.round(level)}%.
            </p>
            <p className="text-sm text-text-2">
              Estimate from your own shifts: {Math.round(shiftKm)} km over {shiftHours.toFixed(1)} hours, applied to
              this {windowHours}-hour window, at today's rated range per percent. Charging on the way and the cold are
              not included.
            </p>
          </Card>
        )}
        {preparation && (
          <Card title="Departure board">
            <p>{preparation.line}</p>
            {preparation.winter && <p>{preparation.winter.text}</p>}
          </Card>
        )}
      </DiscreetPanel>
    </div>
  );
}
