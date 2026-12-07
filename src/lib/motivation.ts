import { addMonths, loanSchedule } from "./loan";
import type { PlanInput, PlanResult } from "./planner";

export type PayoffMilestone = { percent: number; date: string };

/** Locate principal milestones along the existing regular-payment schedule and simulated lump sums. */
export function payoffMilestones(plan: PlanInput, result: PlanResult, principal: number): PayoffMilestone[] {
  if (!result.ok || principal <= 0 || plan.balance <= 0 || plan.payment <= 0) return [];
  const ahead = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].filter((pct) => plan.balance > principal * (1 - pct / 100) + 0.005).slice(0, 3);
  const milestones: PayoffMilestone[] = [];
  const lumps = new Map(result.lumps.map((lump) => [lump.date, lump.amount]));
  const schedule = (balance: number, firstPayment: string) => loanSchedule({ principal: balance, firstPayment, payment: plan.payment, ratePct: plan.ratePct });
  let payments = schedule(plan.balance, plan.nextDate);
  let index = 0;
  for (let i = 0; i < result.months && ahead.length; i++) {
    const date = addMonths(plan.nextDate, i);
    const payment = payments[index++];
    if (!payment) break;
    const lump = lumps.get(date);
    const balance = date === result.endDate ? 0 : Math.max(0, payment.balance - (lump ?? 0));
    while (ahead.length && balance <= principal * (1 - ahead[0] / 100) + 0.005) {
      milestones.push({ date, percent: ahead.shift()! });
    }
    if (lump && balance > 0 && ahead.length) {
      payments = schedule(balance, addMonths(plan.nextDate, i + 1));
      index = 0;
    }
  }
  return milestones;
}

export type DriveReason = { text: string; photo: string | null };
