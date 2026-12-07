import { KeyNumbers } from "@/components/key-numbers";
import type { Metadata } from "next";

import { fastShare90, parkedShares } from "@/server/care";
import { HabitsCard } from "./_components/habits-card";
import { Check } from "@/components/check";
import { BatteryCharging, CircleCheck, Clock, Gauge, Plug, ShieldCheck, Zap, Snowflake } from "lucide-react";

import { Disclosure, EmptyState, InfoButton, List, ProgressBar, RingGauge, Row, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { XYChart } from "@/components/charts/xy-chart";
import { PageHeader } from "@/components/page-header";
import { km, longDate } from "@/lib/format";
import { type Battery, getBattery } from "@/server/battery";
import { BatteryGem } from "./battery-gem";
import { getChargingHealth } from "@/server/health-extra";

import { getBatteryReadings } from "@/server/battery-readings";
import { ChargingHealthCards, ForecastCard, ImportedReadingsCard, RangeHistoryCard } from "./_parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Battery health" };

const pct = (v: number | null | undefined, d = 1) => (v == null ? "–" : `${v.toFixed(d)}%`);
const longDate2 = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const flat = "p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5";
const bare = "[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent";

const TIPS = [
  { icon: Plug, text: "Tesla advises keeping the charge limit at 100% and charging to full at least once a week." },
  { icon: Snowflake, text: "Plug in every night in winter, so the car warms the battery from the wall." },
  { icon: Clock, text: "Use Scheduled Departure so the battery is warm and the cabin ready when you leave." },
];

export default async function BatteryPage() {
  const [b, ch] = await Promise.all([getBattery(), getChargingHealth().catch(() => ({ usable: null, totalKwh: 0, cycles: null, months: [] }))]);
  const [fast, parked] = await Promise.all([fastShare90().catch(() => ({ share: null as number | null, sessions: 0 })), parkedShares().catch(() => ({ above90: null as number | null, below10: null as number | null, days: 0, snapshots: 0 }))]);
  const w = b.warranty;
  const now = Date.now();
  const delivered = Date.parse(`${w.delivery}T12:00:00Z`);
  const endYears = new Date(delivered);
  endYears.setUTCFullYear(endYears.getUTCFullYear() + w.years);
  const yearsUsed = Math.min(1, Math.max(0, (now - delivered) / (endYears.getTime() - delivered)));
  const kmUsed = Math.min(1, Math.max(0, b.odometer / w.km));

  const trend = b.fit && b.spreadKm >= 2000 ? `${b.fit.perTenThousandKm >= 0 ? "+" : ""}${b.fit.perTenThousandKm.toFixed(2)}% per 10,000 km` : null;

  return (
    <div className="flex flex-col gap-6">
      <Check name="battery.health" value={b.health == null ? null : b.health.toFixed(1)} />
      <Check name="battery.odometer" value={b.odometer} />
      <PageHeader
        title="Battery health"
        info={
          <InfoButton title="Battery health">
            <p>Measured from the range your car shows at a full charge, compared with when it was new.</p>
            {b.rough && <p>Rough estimate until {longDate(b.roughUntil)}, when there are 6 months of data.</p>}
          </InfoButton>
        }
      />

      <KeyNumbers set="battery" />

      <Card
        variant="hero"
        title="Health now"
        info={
          <InfoButton
            title="Health"
            changeHref="/settings/battery"
            graphic={<p className="t-title-1 figure">{b.health == null ? "–" : b.health.toFixed(1)}<span className="unit">%</span></p>}
            math={[
              { label: "Range at 100% now", value: b.latest ? `${km(b.latest.km)} km` : "–" },
              { op: "÷", label: "Range when new", value: `${b.baseline} km`, edit: { setting: "battery_baseline_km", value: b.baseline } },
              { op: "=", label: "Health", value: pct(b.health) },
            ]}
          >
            <p>Usable kWh come from your recent charges and the range the car shows at a full charge.</p>
          </InfoButton>
        }
      >
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-10">
          <RingGauge percent={b.health ?? 0} size={200} tone="accent" className="size-[180px] md:size-[200px]" label={`Battery health ${b.health == null ? "unknown" : Math.round(b.health)} percent`}>
            <p className="t-hero figure">
              {b.health == null ? "–" : Math.round(b.health)}
              <span className="unit">%</span>
            </p>
          </RingGauge>
          <div className="text-center sm:text-left">
            <BatteryGem health={b.health} />
            <p className="t-title-2">{b.latest ? `${km(b.latest.km)} km at 100% now` : "Charge to 90% or more to get a reading"}</p>
            {b.latest && <p className="t-subhead mt-1 text-text-2">{b.baseline} km when new</p>}
            {b.rough && (
              <p className="t-caption mt-3 inline-block rounded-full bg-warn/14 px-3 py-1 text-warn">Rough estimate until {longDate(b.roughUntil)}</p>
            )}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat
          label="Tesla average at your km"
          value={pct(b.teslaNow)}
          note="Model 3/Y lose about 15% by 320,000 km"
          info={
            <InfoButton title="Tesla average">
              <p>The line comes from Tesla's Impact Report: about 15% lost by 320,000 km.</p>
            </InfoButton>
          }
        />
        {trend ? (
          <Stat label="Trend" value={trend} note={`${b.points.length} readings over ${km(b.spreadKm)} km`} />
        ) : (
          <NotYet label="Trend">Too early. {b.points.length} readings over {km(b.spreadKm)} km so far.</NotYet>
        )}
        {b.to80 ? (
          <Stat label="Reaches 80%" value={`${km(b.to80.km)} km`} note={b.to80.date ? `around ${longDate(b.to80.date)}` : undefined} />
        ) : (
          <NotYet label="Reaches 80%">No drop to project yet.</NotYet>
        )}
        {b.to70 ? (
          <Stat label="Reaches 70%" value={`${km(b.to70.km)} km`} note={b.to70.date ? `around ${longDate(b.to70.date)}` : undefined} />
        ) : (
          <NotYet label="Reaches 70%">No drop to project yet.</NotYet>
        )}
      </div>

      <Card
        title="Readings over the kilometres"
        subtitle="Each dot is a charge that ended at 90% or more"
        info={
          <InfoButton title="Readings">
            <p>Each dot is a charge that ended at 90% or more. The dashed line is Tesla's Model 3/Y average from the Impact Report.</p>
          </InfoButton>
        }
      >
        <HealthChart b={b} />
        <Disclosure label="Show the readings as a table" className="mt-1">
          <table className="t-subhead w-full max-w-xl text-right tabular-nums">
            <thead className="t-footnote text-text-2">
              <tr className="border-b border-separator">
                <th scope="col" className="py-1.5 text-left font-normal">Date</th>
                <th scope="col" className="py-1.5 font-normal">Odometer</th>
                <th scope="col" className="py-1.5 font-normal">Range at 100%</th>
                <th scope="col" className="py-1.5 font-normal">Health</th>
              </tr>
            </thead>
            <tbody>
              {b.points.map((p) => (
                <tr key={p.day} className="border-b border-separator">
                  <td className="py-1.5 text-left">{p.day}</td>
                  <td className="py-1.5">{km(p.odo)} km</td>
                  <td className="py-1.5">{p.km.toFixed(1)} km</td>
                  <td className="py-1.5">{pct(p.health)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Disclosure>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card
          title="Warranty"
          subtitle={`Down to ${w.pct}% capacity`}
          info={
            <InfoButton
              title="Warranty"
              changeHref="/settings/battery"
              math={[
                { label: "Years", value: `${w.years} years`, edit: { setting: "warranty_years", value: w.years } },
                { label: "Or km, whichever comes first", value: `${km(w.km)} km`, edit: { setting: "warranty_km", value: w.km } },
                { label: "Covered down to", value: `${w.pct}%`, edit: { setting: "warranty_pct", value: w.pct } },
                { label: "Delivered on", value: longDate2(w.delivery), edit: { setting: "delivery_date", value: w.delivery } },
              ]}
            >
              <p>
                {w.end.reason === "km"
                  ? `At your pace you reach ${km(w.km)} km before the ${w.years} years are up.`
                  : `At your pace the ${w.years} years run out before ${km(w.km)} km.`}
              </p>

            </InfoButton>
          }
        >
          <p className="t-display figure">{longDate(w.end.date)}</p>
          <div className="mt-5 flex flex-col gap-4">
            <div>
              <p className="t-subhead mb-1.5 flex justify-between">
                <span>Years used</span>
                <span className="text-text-2">{Math.round(yearsUsed * 100)}% of {w.years}</span>
              </p>
              <ProgressBar value={yearsUsed} label="Warranty years used" />
            </div>
            <div>
              <p className="t-subhead mb-1.5 flex justify-between">
                <span>Km used</span>
                <span className="text-text-2">{km(b.odometer)} of {km(w.km)} km</span>
              </p>
              <ProgressBar value={kmUsed} label="Warranty km used" tone="info" />
            </div>
          </div>
        </Card>

        <HabitsCard share={{ above90: parked.above90, below10: parked.below10, fast: fast.share }} parkedDays={parked.days} fastSessions={fast.sessions} />
        <Card
          title="Charging and driving habits"
          subtitle="A rough score out of 100. Higher is kinder to the battery."
          className={flat}
          info={
            <InfoButton title="Habits" math={[{ label: "Hard acceleration is a drive peaking above", value: `${b.hardKw} kW`, edit: { setting: "hard_accel_kw", value: b.hardKw } }]}>
              <p>Each habit scores points. Together they give a rough score out of 100.</p>
            </InfoButton>
          }
        >
          <p className="t-title-1 figure px-4 md:px-5">
            {Math.round(b.score)}
            <span className="unit ml-1">/ 100</span>
          </p>
          <List className={`mt-3 ${bare}`}>
            {b.habits.map((h) => {
              const low = h.points / h.max < 0.6;
              return (
                <Row
                  key={h.id}
                  icon={h.id === "hard" ? Zap : h.id === "full" ? BatteryCharging : Gauge}
                  tone={low ? "warn" : "good"}
                  label={h.label}
                  sub={h.id === "hard" ? `Drives that peaked above ${b.hardKw} kW` : h.note}
                  value={`${Math.round(h.points)}/${h.max}`}
                />
              );
            })}
          </List>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <ForecastCard b={b} />
        <RangeHistoryCard b={b} />
      </div>
      <ChargingHealthCards d={ch} />
      <ImportedReadingsCard readings={await getBatteryReadings()} />

      <Card title="LFP battery tips" className={flat}>
        <List className={bare}>
          {TIPS.map((t) => (
            <Row key={t.text} icon={t.icon} tone="accent" label={<span className="whitespace-normal">{t.text}</span>} />
          ))}
        </List>
      </Card>
    </div>
  );
}

/** A tile for a value that does not exist yet: an icon and one sentence, never a fake zero. */
function NotYet({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="relative flex min-w-0 flex-col rounded-[20px] border bg-surface-1 p-4 shadow-[var(--card-highlight)]">
      <p className="t-subhead text-text-2">{label}</p>
      <EmptyState icon={Clock} className="px-0 py-3">
        {children}
      </EmptyState>
    </div>
  );
}

/** Health % against odometer km. Dots for readings (touch or drag to read one), a dashed line for Tesla's average. */
function HealthChart({ b }: { b: Battery }) {
  if (!b.points.length) return <EmptyState>No readings yet.</EmptyState>;
  const xMax = Math.max(10_000, Math.ceil((b.odometer * 1.15) / 5_000) * 5_000);
  const yMin = Math.min(90, Math.floor(Math.min(...b.points.map((p) => p.health)) - 1));
  const tesla = (k: number) => 100 - (15 * k) / 320_000;
  return (
    <XYChart
      label="Battery health readings against kilometres driven, with Tesla's average"
      points={b.points.map((p) => ({ x: p.odo, y: Math.min(p.health, 101), note: `${p.day} · ${p.km.toFixed(1)} km at 100%` }))}
      lines={[{ name: "Tesla average", points: [{ x: 0, y: tesla(0) }, { x: xMax, y: tesla(xMax) }], dashed: true, color: "var(--text-2)" }]}
      xDomain={[0, xMax]}
      yDomain={[yMin, 101]}
      xTicks={[0, xMax / 2, xMax]}
      yTicks={[yMin, Math.round((yMin + 100) / 2), 100]}
      xFormat="km"
      yFormat="pct"
      headerFallback={{ value: pct(b.health), caption: "Latest average. Touch a dot to read one charge" }}
    />
  );
}
