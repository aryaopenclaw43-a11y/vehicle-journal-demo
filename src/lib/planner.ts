// Payoff planner: what happens to the loan if part of the Uber money goes into a side savings
// account and is paid to the loan as a lump sum each time it reaches a set amount.
// Pure math, shared by the server (defaults) and the browser (the "this month" what-if).
// Assumes the bank keeps the payment the same after a lump sum, so the loan ends sooner.

import { addMonths } from "./loan";

export type PlanInput = {
  balance: number; // owed after the payments already made
  ratePct: number; // yearly interest
  payment: number; // bank payment each month
  nextDate: string; // next payment date, YYYY-MM-DD
  savePct: number; // share of Uber money put in the side account, 0-100
  lumpSum: number; // pay the loan when the side account reaches this
  gasMonthly: number; // gas saved in a normal month, all of it goes to the side account
  uberMonthly: number; // Uber earnings in a normal month
  firstMonthUber?: number; // a different Uber amount for the first month (the what-if)
  firstMonthGas?: number; // a different gas amount for the first month (the what-if)
  uberOverrides?: number[]; // optional month-by-month stress scenario
  initialSide?: number; // a one-off debit or credit to the side account
};

export type PlanResult = {
  months: number; // payments from now until the loan is gone
  endDate: string | null;
  interest: number; // interest from now on
  lumps: { date: string; amount: number }[];
  ok: boolean; // false if it never pays off within 50 years
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export type PlanStep = { date: string; balance: number; side: number; interest: number; lump: number; payment: number };

export function simulate(p: PlanInput, onPayment?: (step: PlanStep) => void): PlanResult {
  const rate = p.ratePct / 100 / 12;
  let bal = p.balance;
  let side = p.initialSide ?? 0;
  let interest = 0;
  const lumps: PlanResult["lumps"] = [];
  const save = Math.max(0, p.savePct) / 100;
  for (let k = 0; k < 600; k++) {
    if (bal <= 0.005) return { months: k, endDate: k ? addMonths(p.nextDate, k - 1) : null, interest: r2(interest), lumps, ok: true };
    const date = addMonths(p.nextDate, k);
    const i = r2(bal * rate);
    interest += i;
    if (p.payment <= i && save === 0 && p.gasMonthly <= 0) break;
    const payment = Math.min(p.payment, bal + i);
    bal = r2(bal + i - payment);
    const first = k === 0;
    const uber = p.uberOverrides?.[k] ?? (first && p.firstMonthUber != null ? p.firstMonthUber : p.uberMonthly);
    const gas = first && p.firstMonthGas != null ? p.firstMonthGas : p.gasMonthly;
    side += save * uber + Math.max(0, gas);
    // Pay a lump sum when the side account reaches it, or clear the loan if the side account can.
    let lump = 0;
    if (bal > 0 && (side >= bal || (p.lumpSum > 0 && side >= p.lumpSum))) {
      const amount = r2(Math.min(bal, side >= bal ? bal : p.lumpSum));
      bal = r2(bal - amount);
      side -= amount;
      lump = amount;
      lumps.push({ date, amount });
    }
    onPayment?.({ date, balance: bal, side, interest: r2(interest), lump, payment });
    if (bal <= 0.005) return { months: k + 1, endDate: date, interest: r2(interest), lumps, ok: true };
  }
  return { months: 600, endDate: null, interest: r2(interest), lumps, ok: false };
}

/** Smallest Uber amount a month that pays the loan off within `months` payments from now. */
export function uberNeededFor(p: Omit<PlanInput, "uberMonthly" | "firstMonthUber">, months: number): number | null {
  if (simulate({ ...p, uberMonthly: 0 }).months <= months) return 0;
  let lo = 0;
  let hi = 50_000;
  if (simulate({ ...p, uberMonthly: hi }).months > months) return null;
  for (let n = 0; n < 40; n++) {
    const mid = (lo + hi) / 2;
    if (simulate({ ...p, uberMonthly: mid }).months <= months) hi = mid;
    else lo = mid;
  }
  return Math.ceil(hi / 10) * 10;
}

/** The same payment the bank would need to end the loan in `months` payments (no lump sums). */
export function paymentFor(balance: number, ratePct: number, months: number) {
  const r = ratePct / 100 / 12;
  if (months <= 0) return balance;
  return r === 0 ? balance / months : (balance * r) / (1 - (1 + r) ** -months);
}
