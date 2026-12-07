import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { RouteSegments } from "@/components/route-segments";
import { money } from "@/lib/format";
import { getPrices } from "@/server/journal-data";
import { getMoneyPage } from "@/server/money";

import { MONEY_SEGMENTS } from "../money/_segments";
import { Calculator, type Defaults } from "./_components/calculator";

export const dynamic = "force-dynamic";

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
export const metadata: Metadata = { title: "Calculator" };

export default async function CalculatorPage() {
  const [p, prices] = await Promise.all([getMoneyPage(), getPrices()]);
  const h = p.home;
  const g = h.goal;
  const pl = p.planner;
  const r = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? 0 : Math.round(n * 10 ** d) / 10 ** d);

  // Your current numbers, so every calculator starts filled in. Nothing typed here is saved.
  const d: Defaults = {
    priceTotal: r(g.loan.priceTotal),
    down: r(g.loan.down),
    rate: r(g.loan.ratePct),
    payment: r(g.loan.payment),
    termYears: r(g.loan.months / 12, 1),
    balance: r(pl.balance),
    nextDate: pl.nextDate,
    paidCount: g.loan.paidCount,
    gasMonthly: r(pl.gasMonthly, 0),
    uberMonthly: r(pl.uberMonthly, 0),
    savePct: pl.savePct,
    lumpSum: pl.lumpSum,
    years: pl.years,
    split: r(h.contributions.split * 100, 0),
    uberTotal: r(h.contributions.uber),
    gasSavedTotal: r(h.contributions.gasSaved),
    gasThisMonth: r(pl.gasThisMonth),
    uberThisMonth: r(pl.uberThisMonth),
    l100: r(h.basis.l100, 1),
    gasPrice: r(h.basis.gasPrice, 3),
    kwh100: r(h.basis.wallKwhPer100, 1),
    homeRate: r(h.basis.avgRate, 4),
    fastRate: r(prices.latest.fast?.price ?? 0, 4),
    fsdPrice: r(h.jar.fsdPrice ?? 0),
    fsdMonths: h.jar.fsdGoalMonths,
    jar: r(h.jar.balance),
    costTotal: r(p.costs.spreadTotal),
    costKm: r(p.costs.km, 0),
    goalTotal: r(g.total),
    insurance: r(p.costs.insuranceMonthly),
    insuranceCount: p.costs.insuranceCount,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Money"
        info={
          <InfoButton title="Calculator">
            <p>Every calculation the dashboard does, in one place. Boxes start with your real numbers. Nothing here is saved.</p>
            <p>
              Up to date as of {day(h.asOf)}: {g.loan.paidCount} loan payments of {money(g.loan.payment, false)} taken off (on the{" "}
              {ordinal(Number(g.loan.firstPayment.slice(8)))}), so {money(pl.balance)} is still owed. Next one comes out {day(pl.nextDate)}. Insurance:{" "}
              {p.costs.insuranceCount} payments of {money(p.costs.insuranceMonthly, false)} so far, next {day(p.costs.insuranceNext)}.
            </p>
          </InfoButton>
        }
      />
      <RouteSegments label="Money view" items={MONEY_SEGMENTS} />
      <Calculator d={d} />
    </div>
  );
}
