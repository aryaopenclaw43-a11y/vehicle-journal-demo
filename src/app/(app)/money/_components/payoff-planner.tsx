"use client";

import { useMemo, useState } from "react";

import { Disclosure, EditValueButton, InfoButton, KSlider, List, NumberField, Row } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { longDate, money } from "@/lib/format";
import { simulate } from "@/lib/planner";
import type { MoneyPage } from "@/server/money";

import { PayoffRoad } from "./payoff-road";

type P = MoneyPage["planner"];

const monthsBetween = (a: string | null, b: string | null) => {
  if (!a || !b) return 0;
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
};
const span = (m: number) => {
  const n = Math.abs(m);
  if (n < 12) return `${n} ${n === 1 ? "month" : "months"}`;
  const y = Math.floor(n / 12);
  const r = n % 12;
  return `${y} ${y === 1 ? "year" : "years"}${r ? ` ${r} ${r === 1 ? "month" : "months"}` : ""}`;
};
const flat = "[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent";
const bare = "p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5";

/** Three end dates on one horizontal timeline: bank plan, side account, target. */
function Timeline({ points }: { points: { label: string; date: string | null; tone: string }[] }) {
  const ts = points.map((p) => (p.date ? Date.parse(`${p.date}T12:00:00Z`) : null));
  const valid = ts.filter((t): t is number => t != null);
  const from = Date.now();
  const to = Math.max(...valid, from + 86_400_000);
  const at = (t: number) => Math.min(100, Math.max(0, ((t - from) / (to - from)) * 100));
  return (
    <div className="px-1 pt-6 pb-16">
      <div className="relative h-1.5 rounded-full bg-surface-3">
        <span className="absolute top-1/2 -left-1 size-3 -translate-y-1/2 rounded-full bg-text-3" aria-hidden="true" />
        <span className="t-caption absolute top-4 left-0 text-text-3">Today</span>
        {points.map((p, i) =>
          ts[i] == null ? null : (
            <span key={p.label} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${at(ts[i] as number)}%` }}>
              <span className={`block size-4 rounded-full border-2 border-[var(--surface-1)] ${p.tone}`} />
            </span>
          ),
        )}
      </div>
      <ul className="mt-9 grid gap-2 sm:grid-cols-3">
        {points.map((p) => (
          <li key={p.label} className="flex items-start gap-2">
            <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${p.tone}`} />
            <span>
              <span className="t-footnote block text-text-2">{p.label}</span>
              <span className="t-headline">{p.date ? longDate(p.date) : "–"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pay the car off sooner: gas saved + part of Uber go to a side account, paid to the loan as lump sums. */
export function PayoffPlanner({ p, paidPct = 0 }: { p: P; paidPct?: number }) {
  const [whatIf, setWhatIf] = useState(Math.round(p.uberMonthly));
  const save = p.savePct / 100;
  const base = useMemo(() => ({ balance: p.balance, ratePct: p.ratePct, payment: p.payment, nextDate: p.nextDate, savePct: p.savePct, lumpSum: p.lumpSum, gasMonthly: p.gasMonthly, uberMonthly: p.uberMonthly }), [p]);

  const asideMonthly = p.gasMonthly + save * p.uberMonthly;
  const plan = p.withPlan;
  const bank = p.bankOnly;
  const onTrack = plan.ok && plan.months <= p.targetMonths;
  const savedInterest = bank.interest - plan.interest;
  const asideThisMonth = p.gasThisMonth + save * p.uberThisMonth;

  const earn = Number.isFinite(whatIf) && whatIf >= 0 ? whatIf : 0;
  const tried = useMemo(() => simulate({ ...base, firstMonthUber: earn }), [base, earn]);
  const zero = useMemo(() => simulate({ ...base, firstMonthUber: 0 }), [base]);
  const triedLater = monthsBetween(plan.endDate, tried.endDate);
  const zeroLater = monthsBetween(plan.endDate, zero.endDate);

  const tier =
    p.uberThisMonth >= p.uberForFreeCar
      ? { word: "Best", good: true, text: "the car pays the whole loan by itself this month" }
      : p.uberFor5 != null && p.uberThisMonth >= p.uberFor5
        ? { word: "Good", good: true, text: `on track to finish in ${p.years} years` }
        : { word: "Not there yet", good: false, text: "keep going, the month isn't over" };
  const sliderMax = Math.max(2000, Math.ceil((p.uberFor5 ?? p.uberMonthly) * 1.5 / 100) * 100, Math.ceil(p.uberMonthly * 2 / 100) * 100);

  return (
    <div className="flex flex-col gap-4">
      <Card
        variant="hero"
        title={`Pay it off in ${p.years} years instead of 8`}
        info={
          <InfoButton title="Side account plan" changeHref="/settings/money" changeLabel="Planner settings">
            <p>
              Put all the gas saved plus {p.savePct}% of Uber into a side bank account. Each time it reaches {money(p.lumpSum, false)}, pay that to the loan on
              top of the usual {money(p.payment, false)}.
            </p>
            <p>Assumes the bank keeps the payment the same, so the loan just ends sooner. Ask that extra payments go straight to the principal with no fee.</p>
          </InfoButton>
        }
      >
        <PayoffRoad endDate={tried.ok ? tried.endDate : null} bankEnd={bank.endDate} targetDate={p.targetDate} lumps={tried.lumps} paidPct={paidPct} onTrack={tried.ok && tried.months <= p.targetMonths} />
        <Timeline
          points={[
            { label: "Bank plan", date: bank.endDate, tone: "bg-text-3" },
            { label: "With the side account", date: plan.ok ? plan.endDate : null, tone: onTrack ? "bg-good" : "bg-warn" },
            { label: `${p.years}-year target`, date: p.targetDate, tone: "bg-champagne" },
          ]}
        />
        <p className={`t-title-2 ${onTrack ? "text-good" : "text-warn"}`}>{onTrack ? "You're on track" : "Not on track yet"}</p>
        <p className="t-footnote mt-1 text-text-2">
          {savedInterest > 0
            ? `${span(monthsBetween(plan.endDate, bank.endDate))} sooner than the bank plan, ${money(savedInterest, false)} less interest.`
            : "No lump sums yet."}
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="A normal month" className={bare}>
          <List className={flat}>
            <Row label="Gas saved (recent pace)" value={money(p.gasMonthly, false)} />
            <Row
              label="Uber earnings"
              sub={p.uberFromSetting ? "your number" : "recent pace"}
              value={<EditValueButton display={money(p.uberMonthly, false)} setting="plan_uber_month" value={p.uberFromSetting ? p.uberMonthly : null} />}
              chevron={false}
            />
            <Row label={`× ${p.savePct}% of Uber`} value={money(save * p.uberMonthly, false)} />
            <Row label={<span className="font-semibold">Put in the side account</span>} value={<span className="font-semibold text-foreground">{money(asideMonthly, false)} a month</span>} />
          </List>
          <p className="t-footnote px-4 pt-2 pb-4 text-text-2 md:px-5">
            {asideMonthly > 0
              ? `Reaches ${money(p.lumpSum, false)} about every ${Math.max(1, Math.ceil(p.lumpSum / asideMonthly))} months: ${plan.lumps.length} lump ${plan.lumps.length === 1 ? "sum" : "sums"} in all${plan.lumps[0] ? `, the first in ${longDate(plan.lumps[0].date)}` : ""}.`
              : "Nothing goes aside yet, so the loan runs the full 8 years."}
          </p>
        </Card>

        <Card
          title={`${p.monthLabel}: put this aside`}
          className={bare}
          info={
            <InfoButton title="Targets for a month of Uber">
              <p>Good: your side account covers the extra beyond {money(p.payment, false)}.</p>
              <p>Best: gas + {p.savePct}% of Uber covers the whole {money(p.paymentFor5, false)}, so nothing comes from your own pocket.</p>
            </InfoButton>
          }
        >
          <List className={flat}>
            <Row label="Gas saved so far" value={money(p.gasThisMonth, false)} />
            <Row label="Uber earned so far" value={money(p.uberThisMonth, false)} />
            <Row label={`× ${p.savePct}% of Uber`} value={money(save * p.uberThisMonth, false)} />
            <Row label={<span className="font-semibold">Move to the side account</span>} value={<span className="font-semibold text-foreground">{money(asideThisMonth, false)}</span>} />
            <Row label={`Good: on track for ${p.years} years`} value={p.uberFor5 == null ? "–" : money(p.uberFor5, false)} />
            <Row label="Best: the car pays it all" value={money(p.uberForFreeCar, false)} />
          </List>
          <p className={`t-subhead px-4 pt-2 pb-4 md:px-5 ${tier.good ? "text-good" : "text-warn"}`}>
            {tier.word}: {tier.text}.
          </p>
        </Card>
      </div>

      <Card title="What if this month I earn…" subtitle="on Uber">
        <p className="t-title-1 figure">{money(earn, false)}</p>
        <KSlider label="Uber earnings this month" value={Math.min(earn, sliderMax)} onChange={setWhatIf} min={0} max={sliderMax} step={50} className="mt-1" />
        <NumberField label="Or type an amount" unit="$" value={String(whatIf)} onChange={(e) => setWhatIf(Number(e.target.value.replace(/[$,\s]/g, "")) || 0)} className="mt-2 max-w-48" />
        <p className="t-body mt-3">
          {money(p.gasMonthly + save * earn, false)} goes aside. Paid off {longDate(tried.endDate)}
          {triedLater === 0 ? ", same as a normal month" : triedLater < 0 ? `, ${span(triedLater)} sooner` : `, ${span(triedLater)} later`}
          {tried.interest !== plan.interest && (
            <> ({tried.interest < plan.interest ? `${money(plan.interest - tried.interest, false)} less` : `${money(tried.interest - plan.interest, false)} more`} interest)</>
          )}
          .
        </p>
        <p className="t-subhead mt-2 text-warn">
          Earn nothing this month: {zeroLater > 0 ? `paid off ${span(zeroLater)} later, ` : ""}
          {money(zero.interest - plan.interest, false)} more interest, and {money(save * p.uberMonthly, false)} less in the side account.
        </p>
      </Card>

      <List
        heading="Plan settings"
        footer={
          p.uberFor5 == null
            ? `Even large Uber months can't finish in ${p.years} years with these settings. Try a smaller lump sum or a longer target.`
            : p.uberFor5 === 0
              ? `Gas savings alone are enough to finish by ${longDate(p.targetDate)}.`
              : `To finish by ${longDate(p.targetDate)}, earn about ${money(p.uberFor5, false)} a month on Uber, so ${money(p.gasMonthly + save * p.uberFor5, false)} goes aside. Same as paying the bank ${money(p.paymentFor5, false)} a month instead of ${money(p.payment, false)}.`
        }
      >
        <Row label="Pay the car off in" value={<EditValueButton display={`${p.years} years`} setting="plan_years" value={p.years} />} chevron={false} />
        <Row label="Share of Uber put aside" value={<EditValueButton display={`${p.savePct}%`} setting="plan_save_pct" value={p.savePct} />} chevron={false} />
        <Row label="Lump sum to the loan" value={<EditValueButton display={money(p.lumpSum, false)} setting="plan_lump_sum" value={p.lumpSum} />} chevron={false} />
      </List>

      {plan.lumps.length > 0 && (
        <Card>
          <Disclosure label="Lump sums, month by month">
            <ul className="t-subhead grid gap-x-6 gap-y-1 pb-2 tabular-nums sm:grid-cols-2 lg:grid-cols-3">
              {plan.lumps.map((l) => (
                <li key={l.date}>
                  {longDate(l.date)}: {money(l.amount, false)}
                </li>
              ))}
            </ul>
          </Disclosure>
        </Card>
      )}
    </div>
  );
}
