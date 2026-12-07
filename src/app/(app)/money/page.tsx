import { KeyNumbers } from "@/components/key-numbers";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { addMonths } from "@/lib/loan";

import { ColumnChart } from "@/components/charts/column-chart";
import { monthSlots } from "@/lib/bookmark-flags";
import { slotFlags } from "@/server/bookmark-flags";
import { Disclosure, InfoButton, ProgressBar, SplitBar, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { EditValueButton } from "@/components/kit/edit-sheet";
import { List, Row } from "@/components/kit/list";
import { Check } from "@/components/check";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { km, money } from "@/lib/format";
import { getMoneyPage } from "@/server/money";
import { getEnvelopes, getEquity } from "@/server/money-depth";
import { today as todayStr } from "@/server/journal-data";
import { EquityCard } from "./_components/equity-card";
import { LookSwitch, lookFrom, MoneyLook } from "./_components/money-look";
import { Envelopes } from "./_components/envelopes";

import { CoversInfo, EarnedBackInfo, JarInfo, MoneyDials, PaidOffInfo } from "../_components/home-money";
import { MONEY_SEGMENTS } from "./_segments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Money" };

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
const monthLabel = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", timeZone: "UTC" });
const monthLong = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", year: "numeric", timeZone: "UTC" });
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  const look = lookFrom((await searchParams).look);
  const p = await getMoneyPage();
  const jar = await cookies();
  const ghost = jar.get("journal-ghost-period")?.value === "on" && jar.get("demo")?.value !== "1";
  const [eq, envs] = await Promise.all([getEquity(p).catch(() => null), getEnvelopes().catch(() => [])]);
  const monthFlags = await slotFlags(monthSlots(p.months.map((m) => m.month)));
  const h = p.home;
  const g = h.goal;
  const L = g.loan;
  const c = h.contributions;
  const def = h.basis.compare;
  const pctGoal = Math.round(c.split * 100);
  const covers = L.payment > 0 ? g.paceMonthly / L.payment : 0;
  const good = covers >= 1;
  const costPerKm = p.costs.km > 0 ? p.costs.spreadTotal / p.costs.km : null;
  const s = h.inputs.settings as Record<string, number | string | null>;
  const tot = (f: (m: (typeof p.months)[number]) => number) => p.months.reduce((a, m) => a + f(m), 0);
  const savedKey = def === "rav4" ? "savedRav4" : "savedCivic";
  const monthly = new Map(p.months.map((row) => [row.month, row]));
  const pct = Math.min(100, g.pct * 100);

  return (
    <div className="flex flex-col gap-6">
      <Check name="money.paidOff" value={g.paidOff} />
      <Link href="/money/instruments?view=future" className="inline-flex min-h-11 self-start items-center text-champagne">Money instruments</Link>
      <Check name="money.paidPct" value={pct} />
      <Check name="money.earnedBack" value={g.earnedBack} />
      <Check name="money.realCost" value={g.outOfPocket} />
      <Check name="money.loanBalance" value={L.balance} />
      <Check name="money.covers" value={Math.round(covers * 100)} />
      <Check name="money.projected" value={g.projected} />
      <PageHeader
        title="Money"
        actions={<Link href="/print" className="inline-flex min-h-11 items-center rounded-full border px-3 text-sm">Print Shop</Link>}
        info={
          <InfoButton title="Money" changeHref="/settings/money" changeLabel="Prices and loan settings">
            <p>
              Your down payment and bank payments pay the car off. Gas savings and {pctGoal}% of Uber earnings count as the car earning that money
              back.
            </p>
            <p>The other {100 - pctGoal}% of Uber goes to a jar for extras like FSD.</p>
          </InfoButton>
        }
      />
      <RouteSegments label="Money view" items={MONEY_SEGMENTS} />
      <KeyNumbers set="money" />

      {/* Hero: paid off, progress toward the goal, and the verdict as one coloured sentence. */}
      <Card variant="hero" title="Loan progress" subtitle={`toward ${money(g.total, false)}`} info={<PaidOffInfo m={h} />}>
        <p className="t-footnote text-text-2">
          {money(g.paidOff, false)} paid: {money(L.down, false)} down + {L.paidCount} bank {L.paidCount === 1 ? "payment" : "payments"} of {money(L.payment, false)} ·{" "}
          {pct < 1 ? pct.toFixed(1) : Math.round(pct)}% done
        </p>
        <ProgressBar
          className="mt-4"
          value={g.pct}
          label="Payoff progress"
          milestones={[0.25, 0.5, 0.75].map((at) => ({ at, label: money(g.total * at, false) }))}
        />
        <p className={`t-title-2 mt-5 ${good ? "text-good" : "text-warn"}`}>
          {g.paceMonthly <= 0 ? "Nothing has come in yet" : `The car covers ${Math.round(covers * 100)}% of each payment`}
        </p>
        {g.projected && <p className="t-footnote mt-1 text-text-2">Last bank payment {new Date(`${g.projected}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" })}.</p>}
      </Card>
      <List heading="Money shortcuts">
        <Row label="Charging costs" sub="Home and fast-charger costs" href="/charging" />
        <Row label="Earnings" sub="Your recorded work income" href="/trips/earnings" />
        <Row label="Money entries" sub="Payments and expenses you added" href="/money/entries" />
      </List>
      <LookSwitch look={look} />
      {look === "dials" ? <MoneyDials m={h} size={190} travel /> : <MoneyLook look={look} />}


      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat label="Earned back" value={money(g.earnedBack, false)} note="Uber and gas saved" info={<EarnedBackInfo m={h} />} />
        <Stat
          label="Real cost so far"
          value={money(g.outOfPocket, false)}
          note="paid off − earned back"
          info={
            <InfoButton
              title="Real cost so far"
              graphic={
                <SplitBar
                  parts={[
                    { label: "Earned back", value: g.earnedBack, tone: "good" },
                    { label: "Real cost to you", value: Math.max(0, g.outOfPocket), tone: "accent" },
                  ]}
                />
              }
              math={[
                { label: "Paid off", value: money(g.paidOff, true) },
                { op: "−", label: "Earned back", value: money(g.earnedBack, true) },
                { op: "=", label: "Real cost to you so far", value: money(g.outOfPocket, true) },
              ]}
            >
              <p>What the car has really cost you so far, after what it earned back.</p>
            </InfoButton>
          }
        />
        <Stat label={`The ${100 - pctGoal}% jar`} value={money(h.jar.balance, false)} tone={h.jar.balance < 0 ? "bad" : undefined} note={`after ${money(h.jar.expensesTotal, false)} of expenses`} info={<JarInfo m={h} />} />
        <Stat
          label="Cost per km"
          value={costPerKm == null ? "–" : `${Math.round(costPerKm * 100)}`}
          unit={costPerKm == null ? undefined : "¢"}
          note={`electricity alone ${(h.basis.elecPerKm * 100).toFixed(1)}¢`}
          info={
            <InfoButton
              title="Cost per km"
              graphic={
                <SplitBar
                  parts={[
                    { label: "Car, spread over the loan", value: p.costs.carMonthly * h.goal.monthsElapsed, tone: "accent" },
                    { label: "Insurance", value: p.costs.insurance, tone: "info" },
                    { label: "Electricity", value: p.costs.electricity, tone: "good" },
                    { label: "Expenses", value: p.costs.expenses, tone: "family" },
                  ]}
                />
              }
            >
              <p>
                The car's full cost spread evenly over the loan ({money(p.costs.carMonthly, false)} a month), plus insurance, electricity and expenses, over{" "}
                {km(p.costs.km)} km.
              </p>
              {p.lifetime && (
                <p>
                  After selling for {money(p.lifetime.resale, false)}, the net cost over the loan is {money(p.lifetime.cost, false)}, or{" "}
                  {Math.round((p.lifetime.cost / p.lifetime.km) * 100)}¢ a km.
                </p>
              )}
            </InfoButton>
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Where the car's money goes"
          className="p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5"
          info={
            <InfoButton
              title="Where the car's money goes"
              graphic={
                <SplitBar
                  parts={[
                    { label: `${pctGoal}% of Uber`, value: c.uber * c.split, tone: "info" },
                    { label: "Gas saved", value: c.gasSaved, tone: "good" },
                    { label: "To the jar", value: c.uber * (1 - c.split), tone: "family" },
                  ]}
                />
              }
            >
              <p>You keep your Uber money, but the car made it. Gas saved and {pctGoal}% of Uber count as earned back. The rest goes to the jar.</p>
            </InfoButton>
          }
        >
          <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
            <Row label="Uber earnings" value={money(c.uber, false)} />
            <Row label={`${pctGoal}% of Uber, earned back`} value={money(c.uber * c.split, false)} />
            <Row label={`Gas saved vs a ${h.basis.carName}`} value={money(c.gasSaved, false)} />
            <Row label={<span className="font-semibold">Earned back by the car</span>} value={<span className="text-foreground font-semibold">{money(g.earnedBack, false)}</span>} />
            <Row label={`${100 - pctGoal}% of Uber to the jar`} value={money(c.uber * (1 - c.split), false)} />
            <Row label="Expenses from the jar" value={`−${money(h.jar.expensesTotal, false)}`} />
          </List>
        </Card>

        <Card
          title="Gas saved, month by month"
          subtitle={`vs a ${h.basis.carName}`}
          info={
            <InfoButton
              title="Gas saved"
              changeHref="/settings/money"
              math={[
                { label: "Gas price", value: h.inputs.gas != null ? `${money(h.inputs.gas, true)}/L` : "–", edit: { price: "gas", value: h.inputs.gas }, note: h.basis.gasNote?.startsWith("NRCan") && h.basis.gasFrom ? `Demo region average, week of ${shortDay(h.basis.gasFrom)}, updates by itself` : undefined },
                { label: "Civic Hybrid", value: `${s.compare_civic_l100} L/100 km`, edit: { setting: "compare_civic_l100", value: s.compare_civic_l100 } },
                { label: "RAV4 Hybrid", value: `${s.compare_rav4_l100} L/100 km`, edit: { setting: "compare_rav4_l100", value: s.compare_rav4_l100 } },
                { label: "Compared with", value: h.basis.carName, edit: { setting: "compare_default", value: s.compare_default } },
                { label: "Electricity", value: `${h.basis.wallKwhPer100.toFixed(1)} kWh/100 km`, note: `about ${(h.basis.avgRate * 100).toFixed(1)}¢ a kWh` },
              ]}
            >
              <p>What gas would have cost in each hybrid, minus what the electricity cost.</p>
            </InfoButton>
          }
        >
          <ColumnChart
            label="Gas saved per month"
            unit="$"
            decimals={0}
            categories={p.months.map((m, i) => ({
              label: monthLabel(m.month), flag: monthFlags[i], values: [Math.round(m[savedKey] * 100) / 100], detail: [`${km(m.km)} km`],
              previous: ghost && m.month < h.asOf.slice(0, 7) ? monthly.get(addMonths(`${m.month}-01`, -12).slice(0, 7))?.[savedKey] ?? null : undefined,
            }))}
            ghostLabel={ghost ? "Same completed month last year" : undefined}
            series={[{ name: "Saved", color: "var(--info)" }]}
            headerFallback={{ value: money(tot((m) => m[savedKey]), true), caption: `Saved since ${shortDay(g.start)}` }}
          />
          <Disclosure label="Show the months as a table" className="mt-2">
            <div className="-mx-1 overflow-x-auto">
              <table className="t-subhead w-full min-w-[520px] text-right tabular-nums">
                <caption className="sr-only">Gas saved per month</caption>
                <thead className="t-footnote text-text-2">
                  <tr className="border-b border-separator">
                    <th scope="col" className="py-2 text-left font-normal">Month</th>
                    <th scope="col" className="py-2 font-normal">Km</th>
                    <th scope="col" className="py-2 font-normal">Electricity</th>
                    <th scope="col" className="py-2 font-normal">Civic</th>
                    <th scope="col" className="py-2 font-normal">RAV4</th>
                    <th scope="col" className="py-2 font-normal">Uber</th>
                  </tr>
                </thead>
                <tbody>
                  {p.months.map((m) => (
                    <tr key={m.month} className="border-b border-separator">
                      <th scope="row" className="py-2 text-left font-normal">
                        {monthLong(m.month)}
                        {m.offlineKm > 1 && <span className="t-caption block text-text-3">{km(m.offlineKm)} km not recorded</span>}
                      </th>
                      <td>{km(m.km)}</td>
                      <td>{money(m.electricity, true)}</td>
                      <td>{money(m.savedCivic, true)}</td>
                      <td>{money(m.savedRav4, true)}</td>
                      <td>{money(m.uber, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Disclosure>
        </Card>

        <Card
          title="What the car has cost"
          subtitle={`Since you bought it on ${shortDay(g.start)}, about ${g.monthsElapsed.toFixed(1)} months`}
          className="p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5"
          info={
            <InfoButton
              title="What the car has cost"
              changeHref="/settings/money"
              graphic={
                <SplitBar
                  parts={[
                    { label: "Down payment", value: p.costs.down, tone: "accent" },
                    { label: "Loan", value: p.costs.paymentsMade, tone: "info" },
                    { label: "Insurance", value: p.costs.insurance, tone: "family" },
                    { label: "Electricity", value: p.costs.electricity, tone: "good" },
                    { label: "Expenses", value: p.costs.expenses, tone: "warn" },
                  ]}
                />
              }
              math={[
                { label: "Insurance a month", value: money(p.costs.insuranceMonthly, false), edit: { setting: "insurance_month", value: s.insurance_month }, note: `on the ${ordinal(Number(p.costs.insuranceNext.slice(8)))} each month, next ${shortDay(p.costs.insuranceNext)}` },
                { label: "Resale value after the loan", value: typeof s.resale_estimate === "number" ? money(s.resale_estimate, false) : "not set", edit: { setting: "resale_estimate", value: s.resale_estimate } },
              ]}
            >
              <p>Money paid out: down payment, loan payments made, insurance, electricity and expenses.</p>
            </InfoButton>
          }
        >
          <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
            <Row label="Down payment" value={money(p.costs.down, false)} />
            <Row label="Loan payments" sub={`${p.costs.paymentsCount} × ${money(p.costs.payment, false)}: ${money(p.costs.interestSoFar, false)} interest`} value={money(p.costs.paymentsMade, false)} />
            <Row label="Insurance" sub={`${p.costs.insuranceCount} paid so far`} value={money(p.costs.insurance, false)} />
            <Row label="Electricity" value={money(p.costs.electricity, false)} />
            <Row label="Expenses" value={money(p.costs.expenses, false)} />
            <Row label={<span className="font-semibold">Paid so far</span>} value={<span className="text-foreground font-semibold">{money(p.costs.paidTotal, false)}</span>} />
          </List>
        </Card>

        <Card
          title="The loan"
          className="p-0 md:p-0 [&>header]:px-4 [&>header]:pt-4 md:[&>header]:px-5 md:[&>header]:pt-5"
          info={
            <InfoButton
              title="The loan"
              changeHref="/settings/money"
              math={[
                { label: "Price with tax and freight", value: money(L.priceTotal, false), edit: { setting: "car_price_total", value: s.car_price_total } },
                { op: "−", label: "Down payment", value: money(L.down, false), edit: { setting: "down_payment", value: s.down_payment } },
                { op: "=", label: "Borrowed", value: money(L.principal, false) },
                { label: "Interest a year", value: `${L.ratePct}%`, edit: { setting: "loan_rate_pct", value: s.loan_rate_pct } },
              ]}
            >
              <p>Worked out monthly from the rate. Your bank may charge interest daily, so its statement can differ by a few dollars.</p>
            </InfoButton>
          }
        >
          <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
            <Row label="Still owed" sub={`of ${money(L.principal, false)} borrowed at ${L.ratePct}%`} value={money(L.balance, false)} />
            {L.next && <Row label="Next payment" sub={`${money(L.next.interest, false)} of it is interest`} value={`${money(L.next.payment, false)}, ${shortDay(L.next.date)}`} />}
            {L.lastPayment && <Row label="Last payment" sub={`payment ${L.months} of ${L.months}`} value={`${money(L.lastPayment.payment, true)}, ${longDay(L.lastPayment.date)}`} />}
            <Row label="Interest over the whole loan" value={money(L.totalInterest, false)} />
            {p.lifetime == null && (
              <Row label="Resale value after the loan" value={<EditValueButton display="not set" setting="resale_estimate" value={s.resale_estimate} />} chevron={false} />
            )}
          </List>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {eq && <EquityCard view={eq.view} values={eq.values} today={todayStr()} />}
        <Envelopes jar={h.jar.balance} envelopes={envs} />
      </div>
      <List>
        <Row label="Medals" sub="Earned and still to come" href="/money/milestones" />
        <Row label="Gas twin" sub="What a gas car would have spent on your kilometres" href="/money/gas-twin" />
        <Row label="Month duel" sub="Two months side by side" href="/money/duel" />
        <Row label="Year book" sub={`${new Date().getFullYear()}, one page as a PDF`} href={`/api/yearbook?year=${new Date().getFullYear()}`} />
        <Row label="Photo albums" sub="Drive photos by day" href="/drives/albums" />
      </List>
    </div>
  );
}
