import type { Metadata } from "next";

import { Check } from "@/components/check";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { getMoneyPage } from "@/server/money";
import { getEquity } from "@/server/money-depth";
import { today as todayStr } from "@/server/journal-data";
import { AfterPayoff } from "../_components/after-payoff";
import { EquityCard } from "../_components/equity-card";

import { MONEY_SEGMENTS } from "../_segments";
import { ExtraPayment } from "../_components/extra-payment";
import { PayoffPlanner } from "../_components/payoff-planner";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Money planner" };

export default async function PlannerPage() {
  const p = await getMoneyPage();
  const eq = await getEquity(p).catch(() => null);
  const wp = p.planner.withPlan;
  const endLabel = wp.ok && wp.endDate ? new Date(`${wp.endDate}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" }) : null;
  return (
    <div className="flex flex-col gap-6">
      <Check name="planner.endDate" value={p.planner.withPlan.ok ? (p.planner.withPlan.endDate ?? "now") : "none"} />
      <Check name="planner.interest" value={p.planner.withPlan.ok ? p.planner.withPlan.interest : null} />
      <PageHeader title="Money" />
      <a className="inline-flex min-h-11 self-start items-center text-champagne" href="/money/instruments?view=future">Interest and rate what-if</a>
      <RouteSegments label="Money view" items={MONEY_SEGMENTS} />
      <PayoffPlanner p={p.planner} paidPct={Math.min(100, p.home.goal.pct * 100)} />
      {wp.ok && <AfterPayoff endLabel={endLabel} payment={p.planner.payment} uberShare={(p.planner.savePct / 100) * p.planner.uberMonthly} />}
      {eq && <EquityCard view={eq.view} values={eq.values} today={todayStr()} />}
      <ExtraPayment base={{ balance: p.planner.balance, ratePct: p.planner.ratePct, payment: p.planner.payment, nextDate: p.planner.nextDate }} />
    </div>
  );
}
