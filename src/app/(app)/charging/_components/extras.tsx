import { Clock, Map as MapIcon } from "lucide-react";

import { ColumnChart } from "@/components/charts/column-chart";
import { InfoButton, SplitBar, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { money } from "@/lib/format";
import type { getCostByPlace, getEfficiencyByPlace, getHomeStreak, getLimitAdvice, getPhantomDrain } from "@/server/charging-extra";
import { TZ } from "@/server/journal-data";

import { CostTabs } from "./client-bits";
import { awayNote } from "@/lib/away-mode";
import { monthSlots } from "@/lib/bookmark-flags";
import { slotFlags } from "@/server/bookmark-flags";
import { previousByMonth } from "@/lib/ghost-month";
import { ghostPeriodOn } from "@/server/ghost";

const shortMonth = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", timeZone: "UTC" });
const TONE = { home: "accent", fast: "warn", other: "info", free: "good" } as const;

/** Item 65: totals and cost per kWh for home, fast chargers, other places and free charging. */
export function CostCard({ d, range }: { d: Awaited<ReturnType<typeof getCostByPlace>>; range: string }) {
  return (
    <Card
      title="Cost by place"
      subtitle={`Since ${d.from === "2000-01-01" ? "the start" : d.from}`}
      info={
        <InfoButton
          title="Cost by place"
          math={[...d.rows.map((r) => ({ label: r.label, value: `${r.kwh.toFixed(0)} kWh`, note: money(r.cost, true) })), { op: "=" as const, label: "Total", value: money(d.totalCost, true), note: `${d.totalKwh.toFixed(0)} kWh` }]}
        >
          <p>Each session costs what the Charging page says: the landlord price at home, the amount you entered or the place's rate away. Home includes kWh you typed in from the Tesla app. Free means a session away from home that cost nothing.</p>
        </InfoButton>
      }
    >
      <div className="mb-3">
        <CostTabs value={range} />
      </div>
      {d.rows.length === 0 ? (
        <p className="t-subhead text-text-2">No charging in this period.</p>
      ) : (
        <>
          <p className="t-title-1 figure">{money(d.totalCost, true)}</p>
          <p className="t-footnote mb-3 text-text-2">{d.totalKwh.toFixed(0)} kWh in all</p>
          <SplitBar parts={d.rows.map((r) => ({ label: `${r.label} ${money(r.cost, false)}`, value: r.cost || 0.0001, tone: TONE[r.key as keyof typeof TONE] }))} />
          <List className="mt-3 [&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
            {d.rows.map((r) => (
              <Row key={r.key} label={r.label} sub={`${r.sessions} ${r.sessions === 1 ? "session" : "sessions"} · ${r.kwh.toFixed(0)} kWh`} value={r.perKwh == null ? "–" : `$${r.perKwh.toFixed(3)} / kWh`} />
            ))}
          </List>
        </>
      )}
    </Card>
  );
}

export function EfficiencyCard({ rows }: { rows: Awaited<ReturnType<typeof getEfficiencyByPlace>> }) {
  return (
    <Card
      title="Charging efficiency by place"
      info={
        <InfoButton title="Session efficiency">
          <p>Energy added to the battery divided by energy taken from the charger. Sessions missing either number are left out. Slow charging and cold weather lose more.</p>
        </InfoButton>
      }
      className="p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5"
    >
      <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
        {rows.length === 0 ? <Row label="No sessions with both numbers yet" /> : rows.map((r) => <Row key={r.place} label={(r.place ?? "Unknown place").split(",")[0]} sub={`${r.n} ${r.n === 1 ? "session" : "sessions"}`} value={`${(r.efficiency * 100).toFixed(0)}%`} />)}
      </List>
    </Card>
  );
}

export function StreakCard({ s }: { s: Awaited<ReturnType<typeof getHomeStreak>> }) {
  return (
    <Card
      title="Home charging streak"
      info={
        <InfoButton title="Home charging streak">
          <p>Nights in a row the car was plugged in at home at 3 a.m. The streak counts to last night if tonight has not happened yet.</p>
          {s.away > 0 && <p>Away mode: {awayNote(s.away)}. An away day neither counts nor breaks the streak.</p>}
        </InfoButton>
      }
    >
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Now" value={String(s.current)} unit={s.current === 1 ? "night" : "nights"} className="p-3" />
        <Stat label="Longest" value={String(s.longest)} unit={s.longest === 1 ? "night" : "nights"} className="p-3" />
        <Stat label="Total" value={String(s.total)} unit="nights" className="p-3" />
      </div>
    </Card>
  );
}

/** Item 71: percent and km lost while parked and not charging. */
export async function PhantomCard({ d }: { d: Awaited<ReturnType<typeof getPhantomDrain>> }) {
  const flags = await slotFlags(monthSlots(d.months.map((m) => m.month)));
  const ghost = await ghostPeriodOn();
  const before = previousByMonth(d.months.map((m) => m.month), d.months.map((m) => Math.round(m.perDayPct * 100) / 100));
  const when = (x: Date) => x.toLocaleDateString("en-CA", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
  return (
    <Card
      title="Phantom drain"
      subtitle="Battery lost while parked and not charging"
      info={
        <InfoButton title="Phantom drain">
          <p>For every stretch of more than 3 hours between two drives with no charging in between: the battery percent and rated km lost, scaled to 24 hours so long and short stops compare. Whether Sentry was on is not recorded by TeslaMate, so it cannot be split out.</p>
        </InfoButton>
      }
    >
      {d.months.length === 0 ? (
        <p className="t-subhead text-text-2">Needs a parked stretch of more than 3 hours without charging.</p>
      ) : (
        <>
          <ColumnChart label="Percent lost per day while parked, by month" unit="% a day" decimals={1} series={[{ name: "Lost per day", color: "var(--warn)" }]} ghostLabel={ghost ? "Previous month" : undefined} categories={d.months.map((m, i) => ({ label: shortMonth(m.month), flag: flags[i], previous: ghost ? before[i] : undefined, values: [Math.round(m.perDayPct * 100) / 100], detail: [`${m.perDayKm.toFixed(1)} km a day`] }))} />
          <List heading="Recent stretches" className="mt-3">
            {d.nights.slice(0, 7).map((n) => (
              <Row key={n.from.toISOString()} label={when(n.from)} sub={`${n.hours.toFixed(0)} h parked`} value={`${n.lostPct}%${n.lostKm != null ? ` · ${n.lostKm.toFixed(1)} km` : ""}`} />
            ))}
          </List>
        </>
      )}
    </Card>
  );
}

/** Item 70: a gentle note, only when the car sat above 90% for more than 12 hours. */
export function AdviceCard({ a }: { a: Awaited<ReturnType<typeof getLimitAdvice>> }) {
  return (
    <Card
      title="Charge limit"
      info={
        <InfoButton title="Charge limit advice">
          <p>Counts charges this month that ended at 90% or more, where the car then waited more than 12 hours before the next drive. Tesla advises full charges for this battery type (LFP), so this is only a note, never a warning.</p>
        </InfoButton>
      }
    >
      <p className="t-body">
        {a.count > 0
          ? `This month the car sat above 90% for more than 12 hours ${a.count} ${a.count === 1 ? "time" : "times"}. It is fine for an LFP battery now and then; driving soon after a full charge is a little kinder.`
          : "No long waits at a full charge this month. Nothing to do."}
      </p>
    </Card>
  );
}

/** Item 68: Sample utility's rate is flat, so there is no cheapest hour unless time-of-use prices are set. */
export function TimeOfUseNote() {
  return (
    <Card
      title="Cheapest hours"
      info={
        <InfoButton title="Cheapest hours">
          <p>A chart of the cheapest time to charge only makes sense when the price changes by time of day. Your landlord price is a single rate, so there is nothing to compare.</p>
        </InfoButton>
      }
    >
      <p className="t-subhead flex items-start gap-2 text-text-2">
        <Clock className="mt-0.5 size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
        Your electricity rate is flat, so every hour costs the same. No time-of-use price is set.
      </p>
    </Card>
  );
}

export function ChargerMapLink() {
  return (
    <List>
      <Row icon={MapIcon} tone="info" label="Charger map" sub="Every place the car has charged" href="/charging/map" />
    </List>
  );
}
