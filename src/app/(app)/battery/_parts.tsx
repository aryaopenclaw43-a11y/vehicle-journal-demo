import { ColumnChart } from "@/components/charts/column-chart";
import { XYChart } from "@/components/charts/xy-chart";
import { monthSlots } from "@/lib/bookmark-flags";
import { slotFlags } from "@/server/bookmark-flags";
import { EmptyState, InfoButton, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { km, longDate } from "@/lib/format";
import type { BatteryReading } from "@/server/battery-readings";
import type { Battery } from "@/server/battery";
import type { getChargingHealth } from "@/server/health-extra";
import { previousByMonth } from "@/lib/ghost-month";
import { ghostPeriodOn } from "@/server/ghost";

const shortMonth = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", timeZone: "UTC" });
const TARGET = 200_000;

/** Item 75: the health trend carried forward in a straight line to 200,000 km. An estimate, and it says so. */
export function ForecastCard({ b }: { b: Battery }) {
  const f = b.fit;
  const enough = f != null && b.spreadKm >= 2000 && b.points.length >= 3;
  const at = enough ? f.intercept + f.slope * TARGET : null;
  const xMax = TARGET;
  const lows = b.points.map((p) => p.health);
  const yMin = Math.floor(Math.min(...lows, at ?? 100, 90) - 1);
  return (
    <Card
      title="Forecast to 200,000 km"
      subtitle="A straight line through your readings. An estimate."
      info={
        <InfoButton
          title="Health forecast"
          math={
            enough
              ? [
                  { label: "Change per 10,000 km", value: `${f.perTenThousandKm.toFixed(2)}%` },
                  { label: "Readings used", value: String(b.points.length) },
                  { label: "Spread of the readings", value: `${km(b.spreadKm)} km` },
                  { op: "=" as const, label: "Health at 200,000 km", value: `${at!.toFixed(1)}%` },
                ]
              : undefined
          }
        >
          <p>The straight line that best fits the readings, extended to 200,000 km. Batteries do not lose health in a straight line: most of the early drop slows down later, so treat this as a rough guide. It needs readings spread over at least 2,000 km.</p>
        </InfoButton>
      }
    >
      {!enough ? (
        <EmptyState>Needs readings spread over at least 2,000 km before a forecast means anything. So far {km(b.spreadKm)} km.</EmptyState>
      ) : (
        <>
          <p className="t-body mb-3">
            If the trend holds, the battery would be at about <strong className="figure">{at!.toFixed(0)}%</strong> by 200,000 km. Tesla's own average at that distance is about {b.points.length ? (100 - (15 * TARGET) / 320_000).toFixed(0) : "–"}%.
          </p>
          <XYChart
            label="Battery health against kilometres, with a straight-line forecast to 200,000 km"
            points={b.points.map((p) => ({ x: p.odo, y: p.health, note: p.day }))}
            lines={[
              { name: "Your trend", points: [{ x: 0, y: f.intercept }, { x: xMax, y: f.intercept + f.slope * xMax }], dashed: true, color: "var(--accent)" },
              { name: "Tesla average", points: [{ x: 0, y: 100 }, { x: xMax, y: 100 - (15 * xMax) / 320_000 }], dashed: true, color: "var(--text-3)" },
            ]}
            xDomain={[0, xMax]}
            yDomain={[yMin, 101]}
            xTicks={[0, 50_000, 100_000, 150_000, 200_000]}
            yTicks={[yMin, Math.round((yMin + 100) / 2), 100]}
            xFormat="km"
            yFormat="pct"
          />
          <p className="t-footnote mt-2 text-text-2">Accent dashes are your trend. Grey dashes are Tesla's average.</p>
        </>
      )}
    </Card>
  );
}

/** Item 76: the range at 100% from charges that ended near full, averaged by month. */
export async function RangeHistoryCard({ b }: { b: Battery }) {
  const by = new Map<string, number[]>();
  for (const p of b.points) by.set(p.day.slice(0, 7), [...(by.get(p.day.slice(0, 7)) ?? []), p.km]);
  const months = [...by].sort(([a], [c]) => a.localeCompare(c)).map(([m, v]) => ({ m, avg: v.reduce((s, x) => s + x, 0) / v.length, n: v.length }));
  const first = months[0];
  const last = months[months.length - 1];
  const flags = await slotFlags(monthSlots(months.map((x) => x.m)));
  const ghost = await ghostPeriodOn();
  const before = previousByMonth(months.map((x) => x.m), months.map((x) => Math.round(x.avg)));
  return (
    <Card
      title="Range at 100% by month"
      info={
        <InfoButton title="Range at 100%">
          <p>For each charge that ended at 90% or more, the rated range the car showed, scaled up to a full 100% charge. The columns are the monthly averages.</p>
        </InfoButton>
      }
    >
      {months.length < 2 ? (
        <EmptyState>Needs readings from at least two months.</EmptyState>
      ) : (
        <>
          <p className="t-body mb-3">
            {last.avg >= first.avg * 0.99
              ? `The full-charge range has held at about ${last.avg.toFixed(0)} km since ${shortMonth(first.m)}.`
              : `The full-charge range went from ${first.avg.toFixed(0)} km in ${shortMonth(first.m)} to ${last.avg.toFixed(0)} km in ${shortMonth(last.m)}, ${(first.avg - last.avg).toFixed(0)} km less.`}
          </p>
          <ColumnChart
            label="Average rated range at 100% charge, by month"
            unit="km"
            series={[{ name: "Range at 100%", color: "var(--accent)" }]}
            categories={months.map((x, i) => ({ label: shortMonth(x.m), flag: flags[i], previous: ghost ? before[i] : undefined, values: [Math.round(x.avg)], detail: [`${x.n} ${x.n === 1 ? "reading" : "readings"}`], rough: x.n < 2 }))}
            roughNote="Rough: a single reading"
            ghostLabel={ghost ? "Previous month" : undefined}
          />
        </>
      )}
    </Card>
  );
}

/** Items 80 and 81: fast-charge share by month, and charging cycles. */
export async function ChargingHealthCards({ d }: { d: Awaited<ReturnType<typeof getChargingHealth>> }) {
  const flags = await slotFlags(monthSlots(d.months.map((m) => m.month)));
  const ghost = await ghostPeriodOn();
  const before = previousByMonth(d.months.map((m) => m.month), d.months.map((m) => Math.round(m.share)));
  const avgShare = d.totalKwh > 0 ? (d.months.reduce((s, m) => s + m.fastKwh, 0) / d.totalKwh) * 100 : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Card
        title="Fast-charge share by month"
        info={
          <InfoButton title="Fast-charge share">
            <p>The share of energy added in sessions where the car reported a fast charger (a DC charger). Home charging counts as the rest. Under 20% is a comfortable level for the battery.</p>
          </InfoButton>
        }
      >
        {d.months.length === 0 ? (
          <EmptyState>No charging recorded yet.</EmptyState>
        ) : (
          <>
            <p className="t-body mb-3">{avgShare < 1 ? "Almost all charging has been at home or on slow chargers." : `About ${avgShare.toFixed(0)}% of all energy so far came from fast chargers.`}</p>
            <ColumnChart
              label="Percent of energy from fast chargers, by month"
              unit="%"
              average={avgShare}
              ghostLabel={ghost ? "Previous month" : undefined}
              series={[{ name: "Fast-charge share", color: "var(--warn)" }]}
              categories={d.months.map((m, i) => ({ label: shortMonth(m.month), flag: flags[i], previous: ghost ? before[i] : undefined, values: [Math.round(m.share)], detail: [`${m.fastKwh.toFixed(0)} of ${m.kwh.toFixed(0)} kWh`] }))}
            />
          </>
        )}
      </Card>
      <Stat
        label="Charging cycles"
        value={d.cycles == null ? "–" : d.cycles.toFixed(1)}
        note={d.cycles == null ? "Needs a charge of 20% or more" : `${d.totalKwh.toFixed(0)} kWh added in all`}
        info={
          <InfoButton
            title="Charging cycles"
            math={
              d.usable
                ? [
                    { label: "Energy added, all charging", value: `${d.totalKwh.toFixed(0)} kWh` },
                    { op: "÷" as const, label: "Usable pack energy (median of your charges)", value: `${d.usable.toFixed(1)} kWh` },
                    { op: "=" as const, label: "Full cycles", value: d.cycles!.toFixed(1) },
                  ]
                : undefined
            }
          >
            <p>One cycle is the same as charging the whole battery once. It adds up partial charges. LFP batteries are rated for well over a thousand cycles.</p>
          </InfoButton>
        }
      />
    </div>
  );
}

/** Capacity readings imported from the owner's export. Hidden when there are none. A table, because there are only a few. */
export function ImportedReadingsCard({ readings }: { readings: BatteryReading[] }) {
  if (!readings.length) return null;
  const last = readings[readings.length - 1];
  return (
    <Card
      title="Capacity readings from your export"
      subtitle={`${readings.length} readings, ${longDate(readings[0].day)} to ${longDate(last.day)}`}
      info={
        <InfoButton title="Capacity readings">
          <p>Max range and usable capacity as reported in the file you imported. They are the car's own estimates at those moments, so they move by a few kilometres from one reading to the next.</p>
        </InfoButton>
      }
    >
      <table className="t-footnote w-full" data-private>
        <caption className="sr-only">Max range and usable capacity by date</caption>
        <thead>
          <tr className="text-left text-text-2">
            <th scope="col" className="pb-2 font-normal">Date</th>
            <th scope="col" className="pb-2 text-right font-normal">Odometer</th>
            <th scope="col" className="pb-2 text-right font-normal">Max range</th>
            <th scope="col" className="pb-2 text-right font-normal">Usable</th>
          </tr>
        </thead>
        <tbody>
          {readings.map((r) => (
            <tr key={r.day + r.km} className="border-t border-separator">
              <td className="py-1.5">{longDate(r.day)}</td>
              <td className="py-1.5 text-right tabular-nums">{km(r.km)}</td>
              <td className="py-1.5 text-right tabular-nums">{r.maxRange == null ? "–" : km(r.maxRange)}</td>
              <td className="py-1.5 text-right tabular-nums">{r.kwh == null ? "–" : `${r.kwh.toFixed(2)} kWh`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
