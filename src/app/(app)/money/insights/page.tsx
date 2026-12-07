import { DestinationHeading } from "../../_components/destination-heading";
import type { Metadata } from "next";

import { CalendarRange, FileText } from "lucide-react";

import { ColumnChart } from "@/components/charts/column-chart";
import { monthSlots } from "@/lib/bookmark-flags";
import { slotFlags } from "@/server/bookmark-flags";
import { InfoButton, SplitBar, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { km, longDate, money } from "@/lib/format";
import { getInsights, type Range } from "@/server/money-extra";

import { MONEY_SEGMENTS } from "../_segments";
import { RangeTabs, ValueSection } from "./_parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Money insights" };

const shortMonth = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", timeZone: "UTC" });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ r?: string; panel?: string }> }) {
  const sp = await searchParams;
  const range: Range = sp.r === "3m" || sp.r === "year" || sp.r === "all" ? sp.r : "6m";
  const i = await getInsights(range);
  const runningFlags = await slotFlags(monthSlots(i.running.map((r) => r.month)));
  const month = i.now.slice(0, 7);
  const c = i.countdown;
  const b = i.breakEven;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Money" />
      <RouteSegments label="Money view" items={MONEY_SEGMENTS} />

      <Card
        variant="hero"
        title="Loan paid off in"
        subtitle="at the current plan"
        info={
          <InfoButton title="Payoff countdown" changeHref="/money/planner" changeLabel="Open the planner">
            <p>Time left until the last loan payment, with the side-account plan from the Planner: gas saved plus part of Uber go to the loan as lump sums.</p>
            {i.bankEnd && <p>With only the bank's regular payment the loan would end on {longDate(i.bankEnd)}.</p>}
          </InfoButton>
        }
      >
        {c ? (
          <>
            <p className="t-display figure">
              {c.years}
              <span className="unit ml-1 mr-3">{c.years === 1 ? "year" : "years"}</span>
              {c.months}
              <span className="unit ml-1 mr-3">{c.months === 1 ? "month" : "months"}</span>
              {c.days}
              <span className="unit ml-1">{c.days === 1 ? "day" : "days"}</span>
            </p>
            <p className="t-subhead mt-1 text-text-2">until {longDate(c.date)}</p>
          </>
        ) : (
          <p className="t-title-2">No payoff date yet. The plan needs a loan balance.</p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card
          title="Interest paid so far"
          info={
            <InfoButton
              title="Interest paid so far"
              math={[
                { label: "Paid to the bank", value: money(i.interest.paid, true) },
                { label: "Of that, principal", value: money(i.interest.principal, true), note: "the part that reduced the loan" },
                { label: "Of that, interest", value: money(i.interest.interest, true) },
              ]}
            >
              <p>Each payment is split into interest and principal. Interest is worked out monthly from the rate; your bank may charge daily, so its statement can differ by a few dollars.</p>
            </InfoButton>
          }
        >
          <p className="t-title-1 figure">{money(i.interest.paid, false)}</p>
          <p className="t-footnote mb-3 text-text-2">paid to the bank so far</p>
          <SplitBar
            parts={[
              { label: `Principal ${money(i.interest.principal, false)}`, value: i.interest.principal, tone: "good" },
              { label: `Interest ${money(i.interest.interest, false)}`, value: i.interest.interest, tone: "warn" },
            ]}
          />
        </Card>

        <Card
          title="Break-even"
          subtitle="When the car has paid for itself"
          info={
            <InfoButton
              title="Break-even date"
              math={[
                { label: "Car price with tax and freight", value: money(b.price, false) },
                { op: "−", label: "Earned so far (gas saved + Uber)", value: money(b.earned, false) },
                { label: "Gas saved a month (recent)", value: money(b.gas, false) },
                { op: "+", label: "Uber a month (recent)", value: money(b.uber, false) },
                { op: "−", label: "Insurance a month", value: money(b.insurance, false) },
                { op: "−", label: "Electricity a month (average)", value: money(b.electricity, false) },
                { op: "=", label: "Net a month", value: money(b.netMonthly, false) },
              ]}
            >
              <p>The day when gas savings plus Uber earnings, after insurance and electricity, add up to the car's price. It assumes the last 90 days continue unchanged, so treat it as a rough guide. It does not count the loan interest.</p>
            </InfoButton>
          }
        >
          {b.date ? (
            <>
              <p className="t-title-1 figure">{longDate(b.date)}</p>
              <p className="t-footnote text-text-2">about {plural(Math.round(b.months ?? 0), "month")} from now at {money(b.netMonthly, false)} a month net</p>
            </>
          ) : b.months === 0 ? (
            <p className="t-title-2">Already there.</p>
          ) : (
            <p className="t-subhead text-text-2">Not at the current pace: the net a month is {money(b.netMonthly, false)}.</p>
          )}
        </Card>
      </div>

      <Card
        title="Gas car comparison"
        subtitle={`Running total: what the same km would have cost in a ${i.gasName}`}
        info={
          <InfoButton title="Gas car comparison" changeHref="/settings/compare" changeLabel="Comparison car settings">
            <p>For every month, the km you drove times the comparison car's litres per 100 km times the gas price of that month, added up. Beside it, the electricity actually used. The gap is what the car has saved you so far.</p>
          </InfoButton>
        }
      >
        {i.running.length ? (
          <>
            <ColumnChart
              label="Running total of gas against electricity"
              unit="$"
              decimals={0}
              series={[
                { name: "Gas, same km", color: "var(--warn)" },
                { name: "Electricity used", color: "var(--good)" },
              ]}
              categories={i.running.map((r, k) => ({ label: shortMonth(r.month), flag: runningFlags[k], values: [Math.round(r.gas), Math.round(r.elec)] }))}
              headerFallback={{ value: money(i.running[i.running.length - 1].gas - i.running[i.running.length - 1].elec, false), caption: "saved so far" }}
            />
          </>
        ) : (
          <p className="t-subhead text-text-2">Needs a month of driving.</p>
        )}
      </Card>

      <Card
        title="Cost per km"
        subtitle={`${km(i.cost.km)} km since ${longDate(i.cost.from.slice(0, 7))}`}
        info={
          <InfoButton
            title="All-in cost per km"
            math={[
              { label: "Loan payments", value: money(i.cost.parts.loan, true) },
              { op: "+", label: "Insurance", value: money(i.cost.parts.insurance, true) },
              { op: "+", label: "Electricity", value: money(i.cost.parts.electricity, true) },
              { op: "+", label: "Expenses", value: money(i.cost.parts.expenses, true) },
              { op: "=", label: "Total", value: money(i.cost.total, true) },
              { op: "÷", label: "Km driven", value: `${km(i.cost.km)} km` },
              { op: "=", label: "Per km", value: i.cost.perKm == null ? "–" : money(i.cost.perKm, true) },
            ]}
          >
            <p>Everything paid out in the period divided by the km driven: loan payments on their payment days, insurance, electricity and expenses. The down payment is not in it, so it differs from the long-run figure on the Overview.</p>
          </InfoButton>
        }
      >
        <div className="mb-3">
          <RangeTabs value={range} />
        </div>
        <p className="t-title-1 figure">{i.cost.perKm == null ? "–" : `${Math.round(i.cost.perKm * 100)}¢`}</p>
        <p className="t-footnote mb-3 text-text-2">a km, all in</p>
        <SplitBar
          parts={[
            { label: `Loan ${money(i.cost.parts.loan, false)}`, value: i.cost.parts.loan, tone: "accent" },
            { label: `Insurance ${money(i.cost.parts.insurance, false)}`, value: i.cost.parts.insurance, tone: "info" },
            { label: `Electricity ${money(i.cost.parts.electricity, false)}`, value: i.cost.parts.electricity, tone: "good" },
            { label: `Expenses ${money(i.cost.parts.expenses, false)}`, value: i.cost.parts.expenses, tone: "family" },
          ]}
        />
      </Card>

      <ValueSection values={i.values} owed={i.owedNow} today={i.now} />

      <Card
        title={<DestinationHeading id="fsd-ownership" label="FSD ownership" focus={sp.panel === "fsd"} />}
        subtitle="From the monthly price and months paid you enter in Settings."
        info={
          <InfoButton title="FSD tracker" changeHref="/settings/fsd" changeLabel="FSD settings">
            <p>Months you have paid for FSD and the total, from the monthly price and the number of months you type in Settings. Cost per FSD km is left out on purpose: the car's data cannot show when FSD was driving.</p>
          </InfoButton>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Months paid" value={String(i.fsd.months)} />
          <Stat label="Total paid" value={i.fsd.total == null ? "–" : money(i.fsd.total, false)} note={i.fsd.price != null ? `${money(i.fsd.price, false)} a month` : "set the monthly price"} />
        </div>
      </Card>

      <List heading="Reports">
        <Row icon={FileText} tone="accent" label="Monthly report" sub="One page for a month, with a PDF" href="/money/report" />
        <Row icon={CalendarRange} tone="info" label="Year in review" sub="The year's totals and records" href={`/year/${i.now.slice(0, 4)}`} />
      </List>
      <p className="sr-only">{month}</p>
    </div>
  );
}
