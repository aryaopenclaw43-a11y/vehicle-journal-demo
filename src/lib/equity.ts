// Equity: the car's market value (typed in by the owner now and then) against what is owed. Pure maths, no database.
// Work order 6, C1. No look-up service: with no entered value there is no equity line.

import type { LoanRow } from "./loan";
import type { PlanInput } from "./planner";

export type ValuePoint = { date: string; value: number };

const day = (s: string) => Date.parse(`${s}T12:00:00Z`);
const r2 = (n: number) => Math.round(n * 100) / 100;

// Same rule as loan.ts addMonths (kept here so this file has no value imports and can be run by a plain script).
function addMonths(d: string, n: number) {
  const [y, m, dd] = d.split("-").map(Number);
  const total = m - 1 + n;
  const year = y + Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(dd, last)).padStart(2, "0")}`;
}

/** What is owed on a date, from the regular payment schedule. */
export function balanceOn(rows: LoanRow[], principal: number, date: string) {
  let b = principal;
  for (const r of rows) {
    if (r.date <= date) b = r.balance;
    else break;
  }
  return b;
}

/** The value on a date: straight lines between entered values, flat before the first and after the last. */
export function valueOn(points: ValuePoint[], date: string) {
  if (!points.length) return null;
  const p = [...points].sort((a, b) => a.date.localeCompare(b.date));
  if (date <= p[0].date) return p[0].value;
  for (let i = 1; i < p.length; i++) {
    if (date <= p[i].date) {
      const t = (day(date) - day(p[i - 1].date)) / (day(p[i].date) - day(p[i - 1].date));
      return p[i - 1].value + (p[i].value - p[i - 1].value) * t;
    }
  }
  return p[p.length - 1].value;
}

/** The balance after each future month at the plan (regular payments plus the plan's lump sums). Mirrors planner.simulate; it does not change it. */
export function planBalances(p: PlanInput): { date: string; balance: number }[] {
  const rate = p.ratePct / 100 / 12;
  let bal = p.balance;
  let side = 0;
  const save = Math.max(0, p.savePct) / 100;
  const out: { date: string; balance: number }[] = [];
  for (let k = 0; k < 600 && bal > 0.005; k++) {
    const date = addMonths(p.nextDate, k);
    const i = r2(bal * rate);
    if (p.payment <= i && save === 0 && p.gasMonthly <= 0) break;
    bal = r2(bal + i - Math.min(p.payment, bal + i));
    side += save * (k === 0 && p.firstMonthUber != null ? p.firstMonthUber : p.uberMonthly) + Math.max(0, p.gasMonthly);
    if (bal > 0 && (side >= bal || (p.lumpSum > 0 && side >= p.lumpSum))) {
      const amount = r2(Math.min(bal, side >= bal ? bal : p.lumpSum));
      bal = r2(bal - amount);
      side -= amount;
    }
    out.push({ date, balance: bal });
  }
  return out;
}

export type EquityView = {
  now: { value: number; owed: number; equity: number; date: string };
  stale: boolean;
  since: string | null;
  monthsAway: number | null;
  never: boolean;
  series: { date: string; value: number | null; owed: number }[];
};

/**
 * Value against loan balance. `since` names the first month the interpolated value was at or above what was owed. When it
 * is not yet, `monthsAway` counts months at the current plan, holding the last entered value flat (that is said on the page).
 */
export function equity(points: ValuePoint[], rows: LoanRow[], principal: number, plan: PlanInput | null, today: string): EquityView | null {
  if (!points.length) return null;
  const p = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const last = p[p.length - 1];
  const owedNow = balanceOn(rows, principal, today);
  const series: EquityView["series"] = [];
  let since: string | null = null;
  for (let d = p[0].date.slice(0, 7) + "-01", n = 0; d <= today && n < 400; d = addMonths(d, 1), n++) {
    const v = valueOn(p, d <= last.date ? d : last.date);
    const owed = balanceOn(rows, principal, d);
    series.push({ date: d, value: v, owed });
    if (since == null && v != null && v >= owed) since = d;
  }
  // If it was once ahead but is behind again, "since" would mislead: only report an unbroken run up to today.
  const lastOk = series.length ? (series[series.length - 1].value ?? 0) >= series[series.length - 1].owed : false;
  if (!lastOk) since = null;
  else {
    for (let i = series.length - 1; i >= 0; i--) {
      if ((series[i].value ?? 0) >= series[i].owed) since = series[i].date;
      else break;
    }
  }
  let monthsAway: number | null = null;
  let never = false;
  if (!lastOk) {
    const traj = plan ? planBalances(plan) : [];
    const idx = traj.findIndex((t) => t.balance <= last.value);
    if (idx >= 0) monthsAway = idx + 1;
    else never = true;
  }
  const days = (day(today) - day(last.date)) / 86_400_000;
  return { now: { value: last.value, owed: owedNow, equity: last.value - owedNow, date: last.date }, stale: days > 90, since, monthsAway, never, series };
}

/** Pours a balance into envelopes in the owner's order: how much each holds (never more than its target). */
export function pour(balance: number, targets: number[]) {
  let left = Math.max(0, balance);
  return targets.map((t) => {
    const put = Math.min(left, t);
    left -= put;
    return { held: put, full: put >= t };
  });
}

/** The three after-payoff views: a monthly figure and a five-year total each. `payment` is the freed bank payment, `uberShare` the monthly Uber saving that goes to the side account. */
export function afterPayoff(payment: number, uberShare: number) {
  const freed = Math.max(0, payment);
  const keep = freed + Math.max(0, uberShare);
  return [
    { key: "keep", title: "Keep saving it", monthly: keep, five: keep * 60, note: "The freed payment and the Uber share both keep going to savings." },
    { key: "cut", title: "Do less Uber", monthly: freed, five: freed * 60, note: "Earn that much less from Uber each month and keep your life the same; the saved side share stops." },
    { key: "split", title: "Split it", monthly: freed / 2 + Math.max(0, uberShare) / 2, five: (freed / 2 + Math.max(0, uberShare) / 2) * 60, note: "Half of the freed payment and half of the Uber share saved, the rest is yours to spend or to drive less." },
  ];
}
