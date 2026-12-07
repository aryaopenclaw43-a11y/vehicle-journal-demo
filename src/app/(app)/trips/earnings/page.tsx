import { KeyNumbers } from "@/components/key-numbers";
import type { Metadata } from "next";

import { Download, Landmark } from "lucide-react";

import { ColumnChart } from "@/components/charts/column-chart";
import { InfoButton, RingGauge, Stat } from "@/components/kit";
import { Btn } from "@/components/kit/button";
import { Card } from "@/components/kit/card";
import { EditValueButton } from "@/components/kit/edit-sheet";
import { List, Row } from "@/components/kit/list";
import { Check } from "@/components/check";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { km, money } from "@/lib/format";
import { getEarningsPage, type Period } from "@/server/uber";
import { getSettings, TZ } from "@/server/journal-data";
import { driveReason } from "@/server/motivation";

import { WhyIDrive } from "../../_components/why-i-drive";
import { DRIVES_SEGMENTS } from "../../drives/_segments";
import { DeadKm, ShiftTimer, StatementImport } from "./_components/parts";
import { EarnTabs } from "./_components/earn-tabs";
import { PeriodTabs } from "./_components/period-tabs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Earnings" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hm = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min`;

export default async function EarningsPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const sp = await searchParams;
  const period: Period = sp.p === "month" || sp.p === "year" ? sp.p : "week";
  const [e, reason] = await Promise.all([
    getEarningsPage(period), getSettings().then(driveReason).catch(() => null),
  ]);
  const year = new Date().getFullYear();
  const goalPct = e.goal && e.goal > 0 ? Math.min(100, (e.weekEarned / e.goal) * 100) : 0;
  const whenOf = (d: Date) => d.toLocaleString("en-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });

  const mathPerHour = [
    { label: "Earned", value: money(e.earned, true) },
    { op: "+" as const, label: "Tips", value: money(e.tips, true) },
    { op: "=" as const, label: "Earned with tips", value: money(e.gross, true) },
    { op: "÷" as const, label: `Hours (${e.hoursFrom})`, value: hm(e.hours) },
    { op: "=" as const, label: "Per hour before electricity", value: e.perHour == null ? "–" : money(e.perHour, true) },
    { op: "−" as const, label: "Electricity for the Uber km", value: money(e.elec, true), note: `${km(e.uberKm)} km × ${(e.elecPerKm * 100).toFixed(1)}¢ a km` },
    { op: "=" as const, label: "Per hour after electricity", value: e.perHourNet == null ? "–" : money(e.perHourNet, true) },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Check name="earnings.gross" value={e.gross} />
      <Check name="earnings.week" value={e.weekEarned} />
      <Check name="earnings.hours" value={e.hours} />
      <PageHeader
        title="Earnings"
        info={
          <InfoButton title="Earnings">
            <p>Your Uber earnings against the hours and km you drove for Uber. Earnings entered for several days are spread evenly over those days. Hours come from your shifts when you use the shift timer, otherwise from the time in drives tagged Uber.</p>
          </InfoButton>
        }
        actions={<PeriodTabs value={period} />}
      />
      <RouteSegments label="Drives view" items={[...DRIVES_SEGMENTS]} />
      <EarnTabs />
      <KeyNumbers set="earnings" />

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat label={e.label} value={money(e.gross, false)} note={e.tips > 0 ? `${money(e.tips, false)} tips (${Math.round((e.tips / e.gross) * 100)}% of it)` : "no tips entered"} />
        <Stat
          label="Per hour"
          value={e.perHour == null ? "–" : money(e.perHour, true)}
          note={e.perHourNet == null ? "needs hours" : `${money(e.perHourNet, true)} after electricity`}
          info={
            <InfoButton title="Earnings per hour" math={mathPerHour}>
              <p>Earnings with tips divided by hours, before and after the electricity the Uber km used.</p>
            </InfoButton>
          }
        />
        <Stat
          label="Per km"
          value={e.perKm == null ? "–" : money(e.perKm, true)}
          note={`${km(e.uberKm)} Uber km`}
          info={
            <InfoButton
              title="Earnings per km"
              math={[
                { label: "Earned with tips", value: money(e.gross, true) },
                { op: "÷", label: "Km in drives tagged Uber", value: `${km(e.uberKm)} km` },
                { op: "=", label: "Per km", value: e.perKm == null ? "–" : money(e.perKm, true) },
              ]}
            >
              <p>Earnings divided by the km of drives tagged Uber in this period.</p>
            </InfoButton>
          }
        />
        <Stat label="Hours" value={hm(e.hours)} note={`from ${e.hoursFrom}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card
          title="Weekly goal"
          info={
            <InfoButton title="Weekly goal" changeHref="/settings/trips" changeLabel="Trip settings">
              <p>The ring shows this week's earnings with tips (Monday to today) against your goal.</p>
            </InfoButton>
          }
        >
          <div className="flex items-center gap-5">
            <RingGauge percent={goalPct} size={104} stroke={10} tone={goalPct >= 100 ? "good" : "accent"} label={`${Math.round(goalPct)} percent of the weekly goal`}>
              <span className="t-title-2 figure">{Math.round(goalPct)}%</span>
            </RingGauge>
            <div>
              <p className="t-title-2">{money(e.weekEarned, false)}</p>
              <p className="t-subhead text-text-2">
                of <EditValueButton display={e.goal ? money(e.goal, false) : "set a goal"} setting="uber_weekly_goal" value={e.goal} />
              </p>
            </div>
          </div>
        </Card>
        <div id="shift" className="grid scroll-mt-20 gap-3">
          <ShiftTimer openSince={e.open ? e.open.startedAt.toISOString() : null} />
          <WhyIDrive reason={reason} />
        </div>
      </div>

      <Card
        title="Best days"
        subtitle="Earnings per hour of Uber driving, by weekday"
        info={
          <InfoButton title="Best days">
            <p>Only daily or weekly earnings totals exist, not each trip, so this is by weekday and not by hour of the day. Each entry is spread over its days. Hours are the Uber-tagged driving time on that weekday. A weekday needs at least half an hour of driving to show.</p>
          </InfoButton>
        }
      >
        <ColumnChart
          label="Earnings per hour by weekday"
          unit="$/h"
          decimals={0}
          series={[{ name: "Per hour", color: "var(--info)" }]}
          categories={e.weekday.map((w) => ({ label: DAYS[w.dow], values: [w.perHour == null ? null : Math.round(w.perHour * 100) / 100], detail: [`${hm(w.hours)} driving`, `${money(w.earned, false)} earned`] }))}
          headerFallback={{ value: "Tap a day", caption: "Per hour of Uber driving" }}
        />
      </Card>

      <DeadKm
        rows={e.shiftRows.map((s) => ({
          id: s.id,
          when: whenOf(s.startedAt),
          hours: hm(((s.endedAt ?? new Date()).getTime() - s.startedAt.getTime()) / 3_600_000),
          km: s.km,
          paidKm: s.paidKm,
          dead: s.dead,
        }))}
      />

      <StatementImport />

      <List heading="For tax time">
        <Row icon={Landmark} tone="accent" label="Tax summary" sub={`${year}: km, earnings and expenses for your accountant`} href={`/trips/earnings/tax?year=${year}`} />
      </List>
      <Card
        title="CRA mileage log"
        subtitle={`${year}, every business trip, with the odometer at the start and end`}
        info={
          <InfoButton title="CRA mileage log">
            <p>Each business trip with date, start, destination, purpose and km, plus total km and the odometer at the start and end of the period. This is the same logbook as on the Uber and family page.</p>
          </InfoButton>
        }
      >
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" asChild>
            <a href={`/api/logbook?from=${year}-01-01&to=${new Date().toISOString().slice(0, 10)}&format=pdf`}>
              <Download aria-hidden />
              PDF
            </a>
          </Btn>
          <Btn asChild>
            <a href={`/api/logbook?from=${year}-01-01&to=${new Date().toISOString().slice(0, 10)}&format=csv`}>
              <Download aria-hidden />
              CSV
            </a>
          </Btn>
        </div>
      </Card>
    </div>
  );
}
