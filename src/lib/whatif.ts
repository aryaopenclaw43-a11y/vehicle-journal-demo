import type { PlanInput, PlanResult } from "./planner";

const MONTH_DAYS = 30.4375;
const WEEK_DAYS = 7;
export const WEEKS_PER_MONTH = MONTH_DAYS / WEEK_DAYS;
const DAY_MS = 86_400_000;

export type Scenario = {
  evenings: number;
  perEvening: number;
  savePct: number;
  lumpSum: number;
  extra: number;
  gasPrice: number | null;
  firstMonth: "normal" | "double" | "skip";
};

export type PlanSettings = Pick<PlanInput, "uberMonthly" | "savePct" | "lumpSum">;

export const SETTING_KEYS = {
  uberMonthly: "plan_uber_month",
  savePct: "plan_save_pct",
  lumpSum: "plan_lump_sum",
} as const;

export function startingScenario(plan: PlanInput, median: number | null, gasPrice: number | null): Scenario {
  const weekly = plan.uberMonthly / WEEKS_PER_MONTH;
  const evenings = weekly <= 0 ? 0 : median && median > 0 ? Math.min(7, weekly / median) : 1;
  return {
    evenings,
    perEvening: evenings > 0 ? weekly / evenings : Math.max(0, median ?? 0),
    savePct: plan.savePct,
    lumpSum: plan.lumpSum,
    extra: 0,
    gasPrice,
    firstMonth: "normal",
  };
}

export function planSettings(plan: PlanInput): PlanSettings {
  return { uberMonthly: plan.uberMonthly, savePct: plan.savePct, lumpSum: plan.lumpSum };
}

export function scenarioInput(plan: PlanInput, reference: Scenario, scenario: Scenario, litresPerMonth: number | null): PlanInput {
  const uberMonthly = reference.evenings === scenario.evenings && reference.perEvening === scenario.perEvening
    ? plan.uberMonthly : Math.round(scenario.evenings * scenario.perEvening * WEEKS_PER_MONTH * 100) / 100;
  const gasMonthly = litresPerMonth != null && reference.gasPrice != null && scenario.gasPrice != null
    ? plan.gasMonthly + litresPerMonth * (scenario.gasPrice - reference.gasPrice) : plan.gasMonthly;
  return {
    ...plan,
    balance: Math.max(0, plan.balance - scenario.extra),
    uberMonthly, gasMonthly, savePct: scenario.savePct, lumpSum: scenario.lumpSum,
    firstMonthUber: scenario.firstMonth === "skip" ? 0 : scenario.firstMonth === "double" ? uberMonthly * 2 : undefined,
  };
}

export function compareScenario(plan: PlanResult, scenario: PlanResult, baselineEvenings: number, scenarioEvenings: number, asOf: string) {
  const time = (date: string) => Date.parse(`${date}T12:00:00Z`);
  const daysToEnd = (result: PlanResult) => result.ok ? Math.max(0, (time(result.endDate ?? asOf) - time(asOf)) / DAY_MS) : null;
  const baseDays = daysToEnd(plan);
  const scenarioDays = daysToEnd(scenario);
  const days = baseDays != null && scenarioDays != null ? baseDays - scenarioDays : null;
  const months = plan.ok && scenario.ok ? plan.months - scenario.months : null;
  const extraEvenings = scenarioDays != null ? Math.max(0, scenarioEvenings - baselineEvenings) * scenarioDays / WEEK_DAYS : 0;
  return {
    days, months, interest: plan.ok && scenario.ok ? plan.interest - scenario.interest : null,
    plannedEvenings: baseDays == null ? null : Math.round(baseDays * baselineEvenings / WEEK_DAYS),
    scenarioEvenings: scenarioDays == null ? null : Math.round(scenarioDays * scenarioEvenings / WEEK_DAYS),
    daysPerEvening: days != null && days > 0 && extraEvenings > 0 ? days / extraEvenings : null,
  };
}

export function payoffDate(result: PlanResult) {
  if (!result.ok) return "No payoff in 50 years";
  if (!result.endDate) return "Paid off now";
  return new Date(`${result.endDate}T12:00:00Z`).toLocaleDateString("en-CA", {
    timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
  });
}
