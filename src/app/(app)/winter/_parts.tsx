import { Flame } from "lucide-react";

import { XYChart } from "@/components/charts/xy-chart";
import { EmptyState, InfoButton, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { money } from "@/lib/format";
import type { getEfficiencyScatter, getPreheat, getSeasonCompare } from "@/server/health-extra";


/** Item 77: every drive over 5 km as a dot, with a fitted curve. */
export function ScatterCard({ d }: { d: Awaited<ReturnType<typeof getEfficiencyScatter>> }) {
  const ys = d.points.map((p) => p.y);
  const yLo = Math.floor((Math.min(...ys, 120) - 10) / 20) * 20;
  const yHi = Math.ceil((Math.max(...ys, 160) + 10) / 20) * 20;
  const lo = Math.floor(d.lo / 5) * 5;
  const hi = Math.max(Math.ceil(d.hi / 5) * 5, lo + 5);
  const step = Math.max(5, Math.ceil((hi - lo) / 5 / 5) * 5);
  const xt: number[] = [];
  for (let t = lo; t <= hi; t += step) xt.push(t);
  const sentence =
    d.at20 != null && d.at0 != null
      ? `At about 20 °C the car uses roughly ${Math.round(d.at20)} Wh/km, and at 0 °C about ${Math.round(d.at0)} Wh/km (${Math.round((d.at0 / d.at20 - 1) * 100)}% more).`
      : d.curve.length
        ? "The curve is drawn only across the temperatures you have driven in."
        : "Needs more drives before a curve can be drawn.";
  return (
    <Card
      title="Energy use against temperature"
      subtitle="Every drive over 5 km"
      info={
        <InfoButton title="Energy use against temperature">
          <p>Each dot is one drive over 5 km: the temperature the car measured and the energy it used per km, from the drop in rated range. The line is a smooth curve fitted to the dots (a degree-2 polynomial). It is shown only when there are at least 6 drives, and only across the temperatures you have actually driven in.</p>
        </InfoButton>
      }
    >
      {d.points.length < 3 ? (
        <EmptyState>Needs at least a few drives over 5 km with a temperature reading.</EmptyState>
      ) : (
        <>
          <p className="t-body mb-3">{sentence}</p>
          <XYChart
            label="Energy use in Wh per km against outside temperature, one dot per drive, with a fitted curve"
            points={d.points.map((p) => ({ x: p.x, y: p.y, note: `${p.km.toFixed(1)} km drive` }))}
            lines={d.curve.length ? [{ name: "Fitted curve", points: d.curve, color: "var(--accent)" }] : []}
            xDomain={[lo, hi]}
            yDomain={[yLo, yHi]}
            xTicks={xt}
            yTicks={[yLo, (yLo + yHi) / 2, yHi]}
            xFormat="temp"
            yFormat="whkm"
            headerFallback={{ value: `${d.points.length} drives`, caption: "Touch a dot to see one drive" }}
          />
        </>
      )}
    </Card>
  );
}

/** Item 78: winter-like and summer-like driving side by side. */
export function SeasonCompare({ d }: { d: Awaited<ReturnType<typeof getSeasonCompare>> }) {
  const sides = [d.winter, d.summer];
  const both = d.winter.wh != null && d.summer.wh != null;
  return (
    <Card
      title="Winter against summer"
      info={
        <InfoButton title="Winter against summer">
          <p>Drives of 3 km or more, split by the temperature the car measured: below 5 °C is winter-like, 15 °C and above is summer-like. Energy use is the median Wh/km, and range is your usable battery energy divided by it. Drives in between are left out. The fair index is the average of each drive against what your own temperature curve expects (100 is normal for the weather), so it shows whether a season was better or worse than its temperature explains.</p>
        </InfoButton>
      }
    >
      {!both ? (
        <EmptyState>Needs drives in both cold (below 5 °C) and warm (15 °C and above) weather. {d.winter.wh == null ? "No cold drives yet." : "No warm drives yet."}</EmptyState>
      ) : (
        <>
          <p className="t-body mb-3">
            Cold driving uses {Math.round((d.winter.wh! / d.summer.wh! - 1) * 100)}% more energy, which cuts range from about {Math.round(d.summer.rangeKm ?? 0)} km to about {Math.round(d.winter.rangeKm ?? 0)} km.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {sides.map((s) => (
              <Stat key={s.name} label={s.name} value={String(Math.round(s.wh!))} unit="Wh/km" note={`${s.rangeKm ? `${Math.round(s.rangeKm)} km range · ` : ""}${s.n} drives${s.index == null ? "" : ` · fair index ${Math.round(s.index)}`}`} />
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

/** Item 79: preheat cost, or an honest "cannot show reliably". */
export function PreheatCard({ d }: { d: Awaited<ReturnType<typeof getPreheat>> }) {
  return (
    <Card
      title="Preheat cost"
      info={
        <InfoButton
          title="Preheat cost"
          math={
            d.reliable
              ? [
                  { label: "Hours preheating while plugged in", value: `${d.pluggedH.toFixed(1)} h` },
                  { op: "×" as const, label: "Assumed power", value: `${d.kw} kW`, note: "Change it in Settings, Car" },
                  { op: "×" as const, label: "Landlord price", value: d.rate == null ? "not set" : `$${d.rate.toFixed(4)} / kWh` },
                  { op: "=" as const, label: "Estimated cost", value: d.cost == null ? "–" : money(d.cost, true) },
                ]
              : undefined
          }
        >
          <p>The car does not report how much energy the heater draws, so this is hours of preheating (seen in the 15-minute log) times an assumed power. Preheating while unplugged uses battery energy instead and is not billed.</p>
        </InfoButton>
      }
    >
      {!d.reliable ? (
        <p className="t-subhead flex items-start gap-2 text-text-2">
          <Flame className="mt-0.5 size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
          Cannot show this reliably yet. Only {d.samples} preheating {d.samples === 1 ? "moment has" : "moments have"} been logged{d.since ? " since logging began" : ""}; it needs at least 3.
        </p>
      ) : (
        <>
          <p className="t-title-1 figure">{d.cost == null ? `${d.kwh.toFixed(1)} kWh` : money(d.cost, true)}</p>
          <p className="t-footnote mb-2 text-text-2">estimate · {d.pluggedH.toFixed(1)} h plugged in, about {d.kwh.toFixed(1)} kWh</p>
          <p className="t-footnote text-text-2">{d.unpluggedH > 0 ? `A further ${d.unpluggedH.toFixed(1)} h of preheating ran on battery power, which is not billed.` : "No preheating on battery power logged."}</p>
        </>
      )}
    </Card>
  );
}
