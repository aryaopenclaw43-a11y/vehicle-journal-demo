import { KeyNumbers } from "@/components/key-numbers";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Check } from "@/components/check";
import { CanIMakeItButton } from "../_components/can-i-make-it";
import { getChargerNotes } from "@/server/ownership";
import { getBillForecast } from "@/server/money-depth";
import { BillForecast } from "./_components/bill-forecast";
import { ChargerNotes } from "./_components/charger-notes";
import { Download } from "lucide-react";

import { InfoButton, List, Row, SplitBar, Stat } from "@/components/kit";
import { Btn } from "@/components/kit/button";
import { Card } from "@/components/kit/card";
import { EditValueButton } from "@/components/kit/edit-sheet";
import { EmptyState } from "@/components/kit/states";
import { PageHeader } from "@/components/page-header";
import { km, money } from "@/lib/format";
import { type ChargeRow, getChargingMonth, monthName } from "@/server/charging";
import { type CostRange, getCostByPlace, getEfficiencyByPlace, getHomeStreak, getLimitAdvice, getPhantomDrain } from "@/server/charging-extra";
import { TZ } from "@/server/journal-data";

import { TimeToFull } from "./_components/client-bits";
import { AdviceCard, ChargerMapLink, CostCard, EfficiencyCard, PhantomCard, StreakCard, TimeOfUseNote } from "./_components/extras";
import { AddHomeEnergy, AwayRow, LandlordPriceNote, LandlordRateRow, ManualRow, MonthStepper } from "./_components/forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charging" };

const kwh = (n: number) => (n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString("en-CA"));
const when = (d: Date) => d.toLocaleString("en-CA", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });
const duration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`);
const short = (place: string | null) => (place ? place.split(",")[0] : "this place");
const flat = "p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5 [&>div]:rounded-none";

function detail(c: ChargeRow, showPlace = true) {
  return `${c.atHome || !showPlace ? "" : `${short(c.place)} · `}${c.startPct}% to ${c.endPct}% · ${duration(c.minutes)}${c.maxKw ? ` · up to ${Math.round(c.maxKw)} kW` : ""}${c.kind === "other" ? "" : ` · ${c.kind}`}`;
}

export default async function ChargingPage({ searchParams }: { searchParams: Promise<{ month?: string; cr?: string; [key: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const { month: requested, cr } = params;
  const range: CostRange = cr === "1m" || cr === "3m" || cr === "year" ? cr : "all";
  const [d, byPlace, eff, streak, advice, phantom] = await Promise.all([
    getChargingMonth(requested),
    getCostByPlace(range),
    getEfficiencyByPlace().catch(() => []),
    getHomeStreak().catch(() => ({ current: 0, longest: 0, total: 0, away: 0 })),
    getLimitAdvice().catch(() => ({ count: 0, longest: 0 })),
    getPhantomDrain().catch(() => ({ stretches: [], nights: [], months: [] })),
  ]);
  if (requested !== undefined && requested !== d.month) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "month" || value === undefined) continue;
      for (const item of Array.isArray(value) ? value : [value]) query.append(key, item);
    }
    query.set("month", d.month);
    redirect(`/charging?${query}`);
  }
  const notes = await getChargerNotes().catch(() => []);
  const forecast = d.isCurrent ? await getBillForecast({ kwhSoFar: d.homeKwh, billSoFar: d.bill, rate: d.rates.length ? d.rates[d.rates.length - 1] : null }).catch(() => null) : null;
  const placeNames = [...new Set(byPlace.rows.map((r) => r.label).filter((p) => p && !/^(home|all)/i.test(p)))];
  const name = monthName(d.month);
  const firstOfMonth = `${d.month}-01`;
  const monthOptions = [...d.months].reverse().map((m) => ({ value: m, label: monthName(m) }));
  const rateLine = d.rates.map((r) => `$${r.toFixed(4)}`).join(" and ");

  return (
    <div className="flex flex-col gap-6">
      <Check name="charging.bill" value={d.bill} />
      <Check name="charging.homeKwh" value={d.homeKwh} />
      <a className="inline-flex min-h-11 self-start items-center text-champagne" href="/money/instruments?view=hydro">Hydro rate what-if</a>
      <PageHeader
        title="Charging"
        info={
          <InfoButton title="Charging and the landlord bill">
            <p>Charges at home are found by place. Fast chargers are kept out of the bill.</p>
          </InfoButton>
        }
        actions={<div className="flex flex-wrap items-center gap-2"><CanIMakeItButton /><MonthStepper months={monthOptions} current={d.month} /></div>}
      />

      <KeyNumbers set="charging" />
      <TimeToFull />

      {/* The bill */}
      <Card
        variant="hero"
        title={`Landlord bill for ${name}${d.isCurrent ? " so far" : ""}`}
        info={
          <InfoButton title="Landlord bill" changeHref="/settings/prices" changeLabel="Prices">
            <p>Home kWh times the landlord's price. Fast chargers are not included. Home kWh you entered by hand are.</p>
            {d.missed.km > 1 && (
              <p>
                TeslaMate was offline for part of {name}. About {km(d.missed.km)} km were driven then, roughly {kwh(d.missed.kwh)} kWh ({money(d.missed.cost, true)}) of
                charging that isn't in this bill. That's an estimate from the odometer, not a reading.
              </p>
            )}
          </InfoButton>
        }
      >
        <p className="t-display figure">{money(d.bill, true)}</p>
        <p className="t-subhead mt-1 text-text-2">
          {d.home.length || d.manual.length ? `${kwh(d.homeKwh)} kWh${rateLine ? ` at ${rateLine} per kWh` : ""}` : `No home charging recorded in ${name}.`}
        </p>
        {forecast && <BillForecast f={forecast} />}
        {d.split.length > 0 && (
          <SplitBar
            className="mt-5"
            parts={d.split.map((s) => ({
              label: `${s.kind === "other" ? "Other" : s.kind} outlet · ${kwh(s.kwh)} kWh · ${money(s.cost, true)}`,
              value: s.kwh,
              tone: s.kind === "120 V" ? "info" : "accent",
            }))}
          />
        )}
        <div className="mt-5">
          <Btn asChild>
            <a href={`/api/bill/${d.month}`}>
              <Download aria-hidden />
              Download PDF
            </a>
          </Btn>
        </div>
      </Card>

      <List footer={d.rateNote ? <LandlordPriceNote note={d.rateNote} /> : undefined}>
        <LandlordRateRow
          current={d.rateNow}
          display={d.rateNow != null ? `$${d.rateNow.toFixed(4)} per kWh` : "not set"}
          defaultFrom={firstOfMonth}
        />
      </List>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card title="Home charges" subtitle={d.homePlace ? `At ${d.homePlace}` : "Home is your most common charging place"} className={flat} footer={undefined}>
          {d.home.length || d.manual.length ? (
            <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
              {[...d.home].reverse().map((c) => (
                <Row key={c.id} label={when(c.start)} sub={`${detail(c)} · ${money(c.cost, true)}`} value={`${kwh(c.used)} kWh`} href={`/charging/${c.id}`} />
              ))}
              {[...d.manual].reverse().map((e) => (
                <ManualRow
                  key={`m${e.id}`}
                  id={e.id}
                  label={`${shortDay(e.start)}${e.end !== e.start ? ` to ${shortDay(e.end)}` : ""}`}
                  sub={`Entered by hand · ${e.source} · ${money(e.cost, true)}`}
                  value={`${kwh(e.kwh)} kWh`}
                  warn={e.overlaps > 0 ? `${e.overlaps} recorded ${e.overlaps === 1 ? "charge falls" : "charges fall"} in these dates too. Check it isn't counted twice.` : undefined}
                />
              ))}
            </List>
          ) : (
            <EmptyState>No home charges in {name}.</EmptyState>
          )}
          <div className="px-4 pb-4 md:px-5 md:pb-5">
            <AddHomeEnergy defaultFrom={firstOfMonth} defaultTo={firstOfMonth} />
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card
            title="Fast chargers and other places"
            subtitle="Not part of the landlord bill"
            className={flat}
            info={
              <InfoButton title="Charging away from home">
                <p>Tap a charge to enter what you paid, or a price per kWh for the place. Otherwise the default fast-charger price is used.</p>
              </InfoButton>
            }
          >
            <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
              <Row label="Default price" value={<EditValueButton display={`$${(d.fastRate ?? 0).toFixed(2)} per kWh`} price="fast" value={d.fastRate} />} chevron={false} />
              {[...d.away].reverse().map((c) => (
                <AwayRow
                  key={c.id}
                  chargeId={c.id}
                  day={c.start.toLocaleDateString("en-CA", { timeZone: TZ })}
                  addressId={c.addressId}
                  place={short(c.place)}
                  label={when(c.start)}
                  sub={`${detail(c)} · ${money(c.cost, true)} ${c.source}`}
                  privateSub={`${detail(c, false)} · ${money(c.cost, true)} ${c.source}`}
                  value={`${kwh(c.used)} kWh`}
                  currentCost={c.source === "entered" ? c.cost : null}
                  currentRate={c.source === "place rate" ? c.rate : null}
                />
              ))}
            </List>
            {d.away.length === 0 && <EmptyState>No charging away from home in {name}.</EmptyState>}
          </Card>

          <Stat
            label="Warming while plugged in"
            value={d.warming.samples < 2 ? "–" : kwh(d.warming.kwh)}
            unit={d.warming.samples < 2 ? undefined : "kWh"}
            tone="warn"
            note={d.warming.samples < 2 ? "Estimate. Starts after the car is plugged in while warming" : `estimate · ${d.warming.warmHours.toFixed(1)} h of warming`}
            info={
              <InfoButton
                title="Warming estimate"
                changeHref="/settings/car"
                math={[{ label: "Power used while warming", value: `${d.warming.warmingKw} kW`, edit: { setting: "warming_kw", value: d.warming.warmingKw } }]}
              >
                <p>It is a rough estimate from the assumed warming power. TeslaMate only records energy while charging.</p>
                {d.warming.coldPluggedHours > 0 && (
                  <p>Plus {d.warming.coldPluggedHours.toFixed(0)} hours plugged in below 0 °C, where the car may draw power to keep the battery warm. That part can't be measured.</p>
                )}
                <p>A plug-in energy meter between the outlet and the charger would measure everything exactly.</p>
              </InfoButton>
            }
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <CostCard d={byPlace} range={range} />
        <div className="flex flex-col gap-4">
          <StreakCard s={streak} />
          <AdviceCard a={advice} />
          <TimeOfUseNote />
        </div>
        <EfficiencyCard rows={eff} />
        <PhantomCard d={phantom} />
      </div>
      <ChargerNotes notes={notes} places={placeNames} />
      <ChargerMapLink />
    </div>
  );
}
