import type { Metadata } from "next";

import { Card, EmptyState } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { getMoneyPage } from "@/server/money";
import { driveReason } from "@/server/motivation";
import { recentEvenings, referenceLitres } from "@/server/playground";
import { payoffMilestones } from "@/lib/motivation";

import { WhyIDrive } from "../../_components/why-i-drive";
import { Playground } from "../_components/playground";
import { MONEY_SEGMENTS } from "../_segments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Playground" };

export default async function PlaygroundPage() {
  const [{ home, planner }, shift] = await Promise.all([getMoneyPage(), recentEvenings()]);
  const [litres, reason] = await Promise.all([referenceLitres(home), driveReason(home.inputs.settings)]);
  const { balance, ratePct, payment, nextDate, gasMonthly, uberMonthly, savePct, lumpSum } = planner;
  const plan = { balance, ratePct, payment, nextDate, gasMonthly, uberMonthly, savePct, lumpSum };
  const milestones = home.inputs.settings.home_motivation === false ? []
    : payoffMilestones(plan, planner.withPlan, home.goal.loan.principal);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Playground" />
      <a className="inline-flex min-h-11 self-start items-center text-champagne" href="/money/instruments?view=target">I need this much by then</a>
      <RouteSegments label="Money view" items={MONEY_SEGMENTS} />
      <WhyIDrive reason={reason} />
      {balance > 0 && payment > 0 ? <Playground key={JSON.stringify(plan)} plan={plan} gasPrice={home.inputs.gas}
        litres={litres} shift={shift} asOf={home.asOf} bankEnd={planner.bankOnly.endDate} milestones={milestones} />
        : <Card><EmptyState pose="road">A loan balance and regular payment are needed to compare payoff dates.</EmptyState></Card>}
    </div>
  );
}
