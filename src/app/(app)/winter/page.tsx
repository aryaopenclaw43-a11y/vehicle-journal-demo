import type { Metadata } from "next";

import { PlugZap } from "lucide-react";

import { ColumnChart } from "@/components/charts/column-chart";
import { EmptyState, InfoButton, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { km } from "@/lib/format";
import { getColdStartSummary } from "@/server/drive-data";
import { getEfficiencyScatter, getPreheat, getSeasonCompare } from "@/server/health-extra";
import { getWinter, ROUGH_BELOW } from "@/server/winter";

import { CarTemp } from "./_components/car-temp";
import { PreheatCard, ScatterCard, SeasonCompare } from "./_parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Winter" };

const deg = (t: number) => `${Math.round(t)}`.replace("-", "−");

export default async function WinterPage() {
  const [w, coldStart, scatter, seasons, preheat] = await Promise.all([
    getWinter(),
    getColdStartSummary().catch(() => null),
    getEfficiencyScatter().catch(() => ({ points: [], curve: [], lo: 0, hi: 0, atMinus20: null, at0: null, at20: null })),
    getSeasonCompare().catch(() => null),
    getPreheat().catch(() => null),
  ]);
  const withData = w.bands.filter((b) => b.wh != null);
  const maxRange = Math.max(...w.bands.map((b) => b.rangeKm ?? 0), 1);
  const cold = w.now.lowNext18h != null && w.now.lowNext18h < 0;
  const nowBand = w.now.temp == null ? null : Math.floor(w.now.temp / 5) * 5;
  // Cold-to-mild scale: bands run coldest (mist) to mildest (champagne).
  const shade = (i: number) => `color-mix(in srgb, var(--accent) ${Math.round((i / Math.max(1, w.bands.length - 1)) * 100)}%, var(--info))`;
  // The table prints coldest last, so walk it from the cold end for the colour.
  const coldFirst = [...w.bands].sort((a, b) => a.band - b.band);
  const colorOf = (band: number) => shade(coldFirst.findIndex((x) => x.band === band));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Winter"
        info={
          <InfoButton title="Winter and temperature">
            <p>How cold changes your range and energy use. Temperatures come from the car while driving and from Open-Meteo for Demo region while parked.</p>
          </InfoButton>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
        <Stat label="Demo region now" value={w.now.temp == null ? "–" : deg(w.now.temp)} unit={w.now.temp == null ? undefined : "°C"} note="Open-Meteo" />
        <CarTemp />
        <Stat
          label="Low in the next 18 hours"
          value={w.now.lowNext18h == null ? "–" : deg(w.now.lowNext18h)}
          unit={w.now.lowNext18h == null ? undefined : "°C"}
          note={
            cold ? (
              <span className="inline-flex items-center gap-1.5 text-warn">
                <PlugZap className="size-4" strokeWidth={1.75} aria-hidden />
                Plug in tonight
              </span>
            ) : (
              "No frost expected"
            )
          }
        />
      </div>

      <Card
        title="Real range at a full charge"
        subtitle={`Bands with fewer than ${ROUGH_BELOW} drives are hatched`}
        info={
          <InfoButton
            title="Real range"
            math={
              w.bestBand?.rangeKm != null && w.usableKwh != null
                ? [
                    { label: "Usable battery", value: `${w.usableKwh.toFixed(1)} kWh`, note: `median of ${w.usableN} charges: energy added ÷ % added` },
                    { op: "÷", label: `Energy use at ${w.bestBand.name}`, value: `${Math.round(w.bestBand.wh!)} Wh/km`, note: "median of that band's drives" },
                    { op: "=", label: "Range at 100%", value: `${Math.round(w.bestBand.rangeKm)} km`, note: "every row works the same way with its own band" },
                  ]
                : undefined
            }
          >
            <p>
              {w.usableKwh
                ? `About ${w.usableKwh.toFixed(1)} kWh usable, from ${w.usableN} charges, divided by your energy use at each temperature.`
                : "Needs a few charges of 20% or more to estimate the usable battery."}
            </p>
            <p>Your coldest recorded drive so far was {w.coldestDrive == null ? "–" : `${deg(w.coldestDrive)} °C`}. The colder rows fill in as winter drives come in.</p>
          </InfoButton>
        }
      >
        <ul className="flex flex-col">
          {w.bands.map((b) => {
            const here = nowBand === b.band;
            const c = colorOf(b.band);
            return (
              <li key={b.band} className={`grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-separator py-2.5 last:border-0 sm:grid-cols-[8rem_minmax(0,1fr)_auto] ${here ? "-mx-2 rounded-[12px] bg-surface-2 px-2" : ""}`}>
                <span className="t-subhead tabular-nums text-text-2">
                  {b.name}
                  {here && <span className="t-caption ml-1.5 rounded-full bg-champagne/14 px-1.5 py-0.5 text-champagne">now</span>}
                </span>
                <span aria-hidden="true" className="block h-3 rounded-r-[4px]" style={{ width: b.rangeKm != null ? `${(b.rangeKm / maxRange) * 100}%` : 0, background: b.rough ? `repeating-linear-gradient(45deg, ${c} 0 3px, color-mix(in srgb, ${c} 25%, transparent) 3px 6px)` : c }} />
                <span className="t-subhead text-right tabular-nums">
                  {b.rangeKm == null ? (
                    <span className="text-text-3">no drives yet</span>
                  ) : (
                    <>
                      <span className="font-semibold">{km(b.rangeKm)} km</span>
                      <span className="t-footnote ml-2 text-text-2">
                        {b.n} {b.n === 1 ? "drive" : "drives"}
                        {b.rough ? ", rough" : ""}
                      </span>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      {coldStart && (
        <Card
          title="Cold-start cost"
          subtitle={`${coldStart.n} drives that started below 0 °C`}
          info={
            <InfoButton
              title="Cold-start cost"
              math={[
                { label: "First 10 minutes", value: `${Math.round(coldStart.first10Wh)} Wh/km` },
                { label: "The rest of the drive", value: `${Math.round(coldStart.restWh)} Wh/km` },
                { op: "=", label: "Extra in the first 10 minutes", value: `${Math.round(coldStart.extraPct)}%` },
              ]}
            >
              <p>On drives that start below 0 °C, the first 10 minutes use more energy per km than the rest while the car and battery warm up. Power is added up over time, so this is an estimate. Each drive shows its own number on its page.</p>
            </InfoButton>
          }
        >
          <p className="t-title-2">About {Math.round(coldStart.extraPct)}% more energy per km in the first 10 minutes</p>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card
          title="Energy use by temperature"
          subtitle={w.bestBand ? `Best band so far: ${w.bestBand.name} at ${Math.round(w.bestBand.wh!)} Wh/km` : undefined}
          info={
            <InfoButton title="Energy use" changeHref="/settings/car" math={[{ label: "Your mild-weather best", value: `${w.best} Wh/km`, edit: { setting: "mild_best_wh_km", value: w.best } }]}>
              <p>Median Wh per km from the battery, from {w.drivesUsed} drives of 3 km or more. The line is your mild-weather best.</p>
            </InfoButton>
          }
        >
          {withData.length ? (
            <ColumnChart
              label="Energy use in Wh per km by outside temperature"
              unit="Wh/km"
              series={[{ name: "Energy use", color: "var(--info)" }]}
              reference={{ value: w.best, label: `best ${w.best}` }}
              categories={[...withData].reverse().map((b) => ({
                label: b.name.replace(" °C", ""),
                values: [b.wh],
                rough: b.rough,
                detail: [
                  `${b.n} ${b.n === 1 ? "drive" : "drives"}`,
                  b.vsBest != null ? `${b.vsBest >= 0 ? "+" : ""}${Math.round(b.vsBest * 100)}% vs your best` : "",
                ].filter(Boolean),
              }))}
              roughNote={`Rough: fewer than ${ROUGH_BELOW} drives`}
            />
          ) : (
            <EmptyState>No drives with temperature data yet.</EmptyState>
          )}
        </Card>

        <Card
          title="Battery lost overnight"
          subtitle={`${w.overnight.counted} nights counted`}
          info={
            <InfoButton title="Overnight loss">
              <p>
                Battery % from parking in the evening to leaving in the morning, by the night's average temperature. Nights with a charge are left out ({w.overnight.chargedNights}).
              </p>
              <p>Plugged-in nights are known only from the day the dashboard started logging the plug. LFP batteries lose more in the cold, so plug in at night in winter.</p>
            </InfoButton>
          }
        >
          {w.overnight.bands.length ? (
            <ColumnChart
              label="Median battery percent lost overnight, plugged in versus unplugged"
              unit="%"
              decimals={1}
              series={[
                { name: "Unplugged", color: "var(--accent)" },
                { name: "Plugged in, not charging", color: "var(--info)" },
              ]}
              categories={[...w.overnight.bands].reverse().map((b) => ({
                label: b.name.replace(" °C", ""),
                values: [b.unplugged, b.plugged],
                detail: [`${b.unpluggedN} unplugged, ${b.pluggedN} plugged-in nights`],
              }))}
            />
          ) : (
            <EmptyState>No overnight parks with weather data yet. Weather history loads within a minute of start-up.</EmptyState>
          )}
        </Card>
      </div>

      <ScatterCard d={scatter} />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {seasons && <SeasonCompare d={seasons} />}
        {preheat && <PreheatCard d={preheat} />}
      </div>
    </div>
  );
}
