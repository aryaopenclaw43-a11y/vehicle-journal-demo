"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";

import { Card } from "@/components/kit/card";
import { FIELD_BOX } from "@/components/kit/fields";
import { SelectMenu } from "@/components/kit/menu";
import { addMonths } from "@/lib/loan";
import { longDate, money } from "@/lib/format";
import { paymentFor, simulate, uberNeededFor } from "@/lib/planner";

export type Defaults = {
  priceTotal: number;
  down: number;
  rate: number;
  payment: number;
  termYears: number;
  balance: number;
  nextDate: string;
  paidCount: number;
  gasMonthly: number;
  uberMonthly: number;
  savePct: number;
  lumpSum: number;
  years: number;
  split: number;
  uberTotal: number;
  gasSavedTotal: number;
  gasThisMonth: number;
  uberThisMonth: number;
  l100: number;
  gasPrice: number;
  kwh100: number;
  homeRate: number;
  fastRate: number;
  fsdPrice: number;
  fsdMonths: number;
  jar: number;
  costTotal: number;
  costKm: number;
  goalTotal: number;
  insurance: number;
  insuranceCount: number;
};

type Field = { key: string; label: string; unit: string; value: (d: Defaults) => number };
type Line = { label: string; value: string; strong?: boolean; tone?: "good" | "warn" };
type Answer = { lines: Line[]; how: string[]; table?: { title: string; head: string[]; rows: string[][]; mark?: number } };
type Calc = { id: string; group: string; title: string; intro: string; fields: Field[]; run: (v: Record<string, number>, d: Defaults) => Answer };

// ---- helpers ----
const $ = (n: number) => money(n, Math.abs(n) < 100);
const $0 = (n: number) => money(n, false);
const pct = (n: number) => `${Math.round(n * 10) / 10}%`;
const num = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString("en-CA");
const span = (m: number) => {
  const n = Math.round(Math.abs(m));
  if (n < 12) return `${n} ${n === 1 ? "month" : "months"}`;
  const y = Math.floor(n / 12);
  const r = n % 12;
  return `${y} ${y === 1 ? "year" : "years"}${r ? ` ${r} ${r === 1 ? "month" : "months"}` : ""}`;
};
const thisMonthDay = (d: Defaults) => d.nextDate;
const bankRun = (balance: number, rate: number, payment: number, start: string) =>
  simulate({ balance, ratePct: rate, payment, nextDate: start, savePct: 0, lumpSum: 0, gasMonthly: 0, uberMonthly: 0 });

const f = (key: string, label: string, unit: string, value: (d: Defaults) => number): Field => ({ key, label, unit, value });

// ---- every calculation, by category ----
const CALCS: Calc[] = [
  // Loan
  {
    id: "loan-payment",
    group: "Car loan",
    title: "Monthly loan payment",
    intro: "What the bank charges each month for a price, down payment, rate and number of years.",
    fields: [
      f("price", "Price with tax and freight", "$", (d) => d.priceTotal),
      f("down", "Down payment", "$", (d) => d.down),
      f("rate", "Interest", "% a year", (d) => d.rate),
      f("years", "Years", "years", (d) => d.termYears),
    ],
    run: (v) => {
      const borrowed = Math.max(0, v.price - v.down);
      const months = Math.round(v.years * 12);
      const pay = paymentFor(borrowed, v.rate, months);
      const total = pay * months;
      return {
        lines: [
          { label: "Borrowed", value: $(borrowed) },
          { label: "Monthly payment", value: $(pay), strong: true },
          { label: "Total paid to the bank", value: $(total) },
          { label: "Total interest", value: $(total - borrowed), tone: "warn" },
          { label: "Whole car cost (down + bank)", value: $(total + v.down) },
        ],
        how: [
          `Borrowed = ${$(v.price)} − ${$(v.down)} = ${$(borrowed)}`,
          `Monthly rate = ${v.rate}% ÷ 12 = ${num(v.rate / 12, 4)}%`,
          `Payment = borrowed × rate ÷ (1 − (1 + rate)^−${months})`,
          `Interest = ${$(pay)} × ${months} − ${$(borrowed)}`,
        ],
      };
    },
  },
  {
    id: "loan-time",
    group: "Car loan",
    title: "How long until the loan is paid",
    intro: "With what you still owe and the monthly payment, when the loan ends and how much interest is left.",
    fields: [
      f("balance", "Still owed", "$", (d) => d.balance),
      f("rate", "Interest", "% a year", (d) => d.rate),
      f("payment", "Monthly payment", "$", (d) => d.payment),
    ],
    run: (v, d) => {
      const r = bankRun(v.balance, v.rate, v.payment, thisMonthDay(d));
      const firstInterest = (v.balance * v.rate) / 100 / 12;
      if (!r.ok)
        return {
          lines: [{ label: "Never paid off", value: "–", tone: "warn", strong: true }],
          how: [`The first month's interest is ${$(firstInterest)}, so the payment must be more than that.`],
        };
      return {
        lines: [
          { label: "Payments left", value: `${r.months} (${span(r.months)})`, strong: true },
          { label: "Last payment", value: longDate(r.endDate) },
          { label: "Interest still to pay", value: $(r.interest), tone: "warn" },
          { label: "Total still to pay", value: $(v.balance + r.interest) },
        ],
        how: [
          `Each month: interest = what's owed × ${v.rate}% ÷ 12 (this month ${$(firstInterest)})`,
          `The rest of ${$(v.payment)} lowers what's owed. Repeat until it reaches $0.`,
        ],
      };
    },
  },
  {
    id: "extra-payment",
    group: "Car loan",
    title: "Pay extra every month",
    intro: "Add a fixed extra amount to every payment and see how much sooner it ends and how much interest you save.",
    fields: [
      f("balance", "Still owed", "$", (d) => d.balance),
      f("rate", "Interest", "% a year", (d) => d.rate),
      f("payment", "Bank payment", "$ a month", (d) => d.payment),
      f("extra", "Extra each month", "$", () => 100),
    ],
    run: (v, d) => {
      const a = bankRun(v.balance, v.rate, v.payment, thisMonthDay(d));
      const b = bankRun(v.balance, v.rate, v.payment + v.extra, thisMonthDay(d));
      return {
        lines: [
          { label: "Without extra, ends", value: longDate(a.endDate) },
          { label: "With extra, ends", value: longDate(b.endDate), strong: true },
          { label: "Sooner by", value: span(a.months - b.months), tone: "good" },
          { label: "Interest saved", value: $(a.interest - b.interest), tone: "good" },
          { label: "Monthly total", value: $(v.payment + v.extra) },
        ],
        how: [`Same loan run twice: once at ${$(v.payment)}, once at ${$(v.payment + v.extra)} a month.`],
      };
    },
  },
  {
    id: "lump-once",
    group: "Car loan",
    title: "One lump sum now",
    intro: "Pay one extra amount today, keep paying the same each month.",
    fields: [
      f("balance", "Still owed", "$", (d) => d.balance),
      f("rate", "Interest", "% a year", (d) => d.rate),
      f("payment", "Bank payment", "$ a month", (d) => d.payment),
      f("lump", "Lump sum", "$", (d) => d.lumpSum),
    ],
    run: (v, d) => {
      const a = bankRun(v.balance, v.rate, v.payment, thisMonthDay(d));
      const left = Math.max(0, v.balance - v.lump);
      const b = bankRun(left, v.rate, v.payment, thisMonthDay(d));
      return {
        lines: [
          { label: "Owed after the lump sum", value: $(left) },
          { label: "Ends", value: left > 0 ? longDate(b.endDate) : "Paid off today", strong: true },
          { label: "Sooner by", value: span(a.months - b.months), tone: "good" },
          { label: "Interest saved", value: $(a.interest - b.interest), tone: "good" },
          { label: "Saved per $1 paid early", value: v.lump > 0 ? `${$(((a.interest - b.interest) / Math.min(v.lump, v.balance)))}` : "–" },
        ],
        how: [`${$(v.balance)} − ${$(v.lump)} = ${$(left)}, then the same ${$(v.payment)} a month.`],
      };
    },
  },

  // Payoff plan
  {
    id: "uber-pocket",
    group: "Payoff plan",
    title: "Uber: pocket or side account",
    intro:
      "Split your Uber money: some for your pocket, some to a side account. Each time the side account reaches the lump sum, it goes to the loan. See how much sooner the car is paid off and how much interest you save.",
    fields: [
      f("uber", "Uber earnings", "$ a month", (d) => d.uberMonthly || 1000),
      f("aside", "Of that, put in the side account", "$ a month", (d) => Math.round((d.uberMonthly || 1000) / 2 / 10) * 10),
      f("gas", "Gas saved, also put aside", "$ a month", (d) => d.gasMonthly),
      f("years", "I want it paid off in", "years from the start", (d) => d.years),
      f("balance", "Still owed", "$", (d) => d.balance),
      f("rate", "Interest", "% a year", (d) => d.rate),
      f("payment", "Bank payment", "$ a month", (d) => d.payment),
      f("lump", "Pay the loan at", "$", (d) => d.lumpSum),
    ],
    run: (v, d) => {
      const start = thisMonthDay(d);
      const aside = Math.max(0, v.aside);
      const pocket = v.uber - aside;
      const run = (a: number) =>
        simulate({ balance: v.balance, ratePct: v.rate, payment: v.payment, nextDate: start, savePct: 100, lumpSum: v.lump, gasMonthly: v.gas, uberMonthly: a });
      const bank = bankRun(v.balance, v.rate, v.payment, start);
      const plan = run(aside);
      const total = aside + v.gas;
      const months = Math.round(v.years * 12 - d.paidCount);
      const need =
        months > 0
          ? uberNeededFor({ balance: v.balance, ratePct: v.rate, payment: v.payment, nextDate: start, savePct: 100, lumpSum: v.lump, gasMonthly: v.gas }, months)
          : null;
      const share = v.uber > 0 ? aside / v.uber : 0;
      const earnFor = need != null && share > 0 ? Math.ceil(need / share / 10) * 10 : null;
      const steps = [0, 100, 200, 300, 500, 750, 1000, 1500];
      if (!steps.includes(Math.round(aside))) steps.push(Math.round(aside));
      steps.sort((a, b) => a - b);
      const rows = steps.map((a) => {
        const r = run(a);
        return [`${$0(a)}`, r.ok ? longDate(r.endDate) : "–", span(bank.months - r.months), $0(bank.interest - r.interest)];
      });
      return {
        lines: [
          { label: "In your pocket", value: `${$(pocket)} a month`, tone: pocket < 0 ? "warn" : undefined },
          { label: "Into the side account (Uber + gas)", value: `${$(total)} a month` },
          { label: `Reaches ${$0(v.lump)} every`, value: total > 0 ? span(Math.ceil(v.lump / total)) : "never" },
          { label: "Car paid off", value: plan.ok ? longDate(plan.endDate) : "–", strong: true },
          { label: "Instead of", value: longDate(bank.endDate) },
          { label: "Sooner by", value: span(bank.months - plan.months), tone: "good" },
          { label: "Interest saved", value: $(bank.interest - plan.interest), tone: "good" },
          {
            label: `To finish in ${num(v.years)} years, put aside from Uber`,
            value: need == null ? "Not possible" : need === 0 ? "$0 (gas is enough)" : `${$0(need)} a month`,
            strong: true,
            tone: need != null && aside >= need ? "good" : "warn",
          },
          {
            label: `Keeping your split (${Math.round(share * 100)}% aside), earn`,
            value: earnFor == null ? "–" : `${$0(earnFor)} a month`,
          },
        ],
        table: { title: "Put aside from Uber each month", head: ["Aside", "Paid off", "Sooner", "Interest saved"], rows, mark: steps.indexOf(Math.round(aside)) },
        how: [
          `Pocket = ${$(v.uber)} − ${$(aside)} = ${$(pocket)}`,
          `Side account = ${$(aside)} Uber + ${$(v.gas)} gas = ${$(total)} a month`,
          `When it reaches ${$0(v.lump)}, pay that to the loan. The ${$0(v.payment)} payment stays the same, so it ends sooner.`,
          need != null && share > 0 ? `Earn = ${$0(need)} ÷ ${Math.round(share * 100)}% = ${$0(earnFor ?? 0)}` : "Put something aside to see how much to earn.",
          pocket < 0 ? "You're putting aside more than you earn." : "",
        ].filter(Boolean),
      };
    },
  },
  {
    id: "side-account",
    group: "Payoff plan",
    title: "Side account with lump sums",
    intro: "Put all gas saved plus part of Uber in a side account. Each time it reaches the lump sum, pay it to the loan.",
    fields: [
      f("balance", "Still owed", "$", (d) => d.balance),
      f("rate", "Interest", "% a year", (d) => d.rate),
      f("payment", "Bank payment", "$ a month", (d) => d.payment),
      f("gas", "Gas saved", "$ a month", (d) => d.gasMonthly),
      f("uber", "Uber earnings", "$ a month", (d) => d.uberMonthly),
      f("save", "Share of Uber saved", "%", (d) => d.savePct),
      f("lump", "Pay the loan at", "$", (d) => d.lumpSum),
    ],
    run: (v, d) => {
      const bank = bankRun(v.balance, v.rate, v.payment, thisMonthDay(d));
      const plan = simulate({ balance: v.balance, ratePct: v.rate, payment: v.payment, nextDate: thisMonthDay(d), savePct: v.save, lumpSum: v.lump, gasMonthly: v.gas, uberMonthly: v.uber });
      const aside = v.gas + (v.uber * v.save) / 100;
      return {
        lines: [
          { label: "Into the side account", value: `${$(aside)} a month` },
          { label: "Lump sum every", value: aside > 0 ? span(Math.ceil(v.lump / aside)) : "never" },
          { label: "Number of lump sums", value: String(plan.lumps.length) },
          { label: "Bank plan ends", value: longDate(bank.endDate) },
          { label: "Your plan ends", value: plan.ok ? longDate(plan.endDate) : "–", strong: true },
          { label: "Sooner by", value: span(bank.months - plan.months), tone: "good" },
          { label: "Interest saved", value: $(bank.interest - plan.interest), tone: "good" },
        ],
        how: [
          `Side account each month = ${$(v.gas)} + ${$(v.uber)} × ${v.save}% = ${$(aside)}`,
          `When it reaches ${$(v.lump)}, that goes to the loan. The ${$(v.payment)} payment stays the same.`,
          plan.lumps[0] ? `First lump sum: ${longDate(plan.lumps[0].date)}` : "No lump sums with these numbers.",
        ],
      };
    },
  },
  {
    id: "uber-needed",
    group: "Payoff plan",
    title: "Uber needed to finish in N years",
    intro: "How much Uber a month (with the side account plan) pays the car off in the years you pick, counted from the first payment.",
    fields: [
      f("years", "Finish in", "years", (d) => d.years),
      f("paid", "Payments already made", "", (d) => d.paidCount),
      f("balance", "Still owed", "$", (d) => d.balance),
      f("rate", "Interest", "% a year", (d) => d.rate),
      f("payment", "Bank payment", "$ a month", (d) => d.payment),
      f("gas", "Gas saved", "$ a month", (d) => d.gasMonthly),
      f("save", "Share of Uber saved", "%", (d) => d.savePct),
      f("lump", "Pay the loan at", "$", (d) => d.lumpSum),
    ],
    run: (v, d) => {
      const months = Math.round(v.years * 12 - v.paid);
      const base = { balance: v.balance, ratePct: v.rate, payment: v.payment, nextDate: thisMonthDay(d), savePct: v.save, lumpSum: v.lump, gasMonthly: v.gas };
      const need = months > 0 ? uberNeededFor(base, months) : null;
      const same = paymentFor(v.balance, v.rate, months);
      const free = v.save > 0 ? Math.max(0, Math.ceil((same - v.gas) / (v.save / 100) / 10) * 10) : null;
      return {
        lines: [
          { label: "Payments left to hit the target", value: months > 0 ? String(months) : "–" },
          { label: "Target date", value: months > 0 ? longDate(addMonths(thisMonthDay(d), months - 1)) : "–" },
          { label: "Uber needed (good)", value: need == null ? "Not possible" : `${$0(need)} a month`, strong: true, tone: need == null ? "warn" : "good" },
          { label: "Same as a bank payment of", value: months > 0 ? `${$(same)} a month` : "–" },
          { label: "Uber so the car pays it all (best)", value: free == null ? "–" : `${$0(free)} a month` },
        ],
        how: [
          `Payments left = ${v.years} × 12 − ${v.paid} = ${months}`,
          "Good: tries Uber amounts until the side-account plan ends in time (rounded up to $10).",
          `Best: (${$(same)} − ${$(v.gas)} gas) ÷ ${v.save}% = Uber so gas + saved Uber cover the whole payment.`,
        ],
      };
    },
  },
  {
    id: "put-aside",
    group: "Payoff plan",
    title: "Put aside this month",
    intro: "What to move to the side account from this month's gas savings and Uber.",
    fields: [
      f("gas", "Gas saved this month", "$", (d) => d.gasThisMonth),
      f("uber", "Uber earned this month", "$", (d) => d.uberThisMonth),
      f("save", "Share of Uber saved", "%", (d) => d.savePct),
      f("have", "Already in the side account", "$", () => 0),
      f("lump", "Pay the loan at", "$", (d) => d.lumpSum),
    ],
    run: (v) => {
      const move = v.gas + (v.uber * v.save) / 100;
      const after = v.have + move;
      return {
        lines: [
          { label: `${v.save}% of Uber`, value: $(v.uber * v.save / 100) },
          { label: "Move to the side account", value: $(move), strong: true },
          { label: "Keep for yourself", value: $(v.uber - (v.uber * v.save) / 100) },
          { label: "Side account after", value: $(after) },
          after >= v.lump
            ? { label: "Ready for a lump sum", value: `Yes, pay ${$0(v.lump)}`, tone: "good" }
            : { label: "Still needed for a lump sum", value: $(v.lump - after), tone: "warn" },
        ],
        how: [`${$(v.gas)} gas + ${$(v.uber)} × ${v.save}% = ${$(move)}`],
      };
    },
  },

  // Earnings
  {
    id: "uber-split",
    group: "Uber and earnings",
    title: "Uber split: goal and jar",
    intro: "How Uber money splits between the car goal and the jar.",
    fields: [
      f("uber", "Uber earnings", "$", (d) => d.uberTotal),
      f("split", "Share to the goal", "%", (d) => d.split),
    ],
    run: (v) => ({
      lines: [
        { label: "To the goal (earned back)", value: $((v.uber * v.split) / 100), strong: true },
        { label: "To the jar", value: $((v.uber * (100 - v.split)) / 100) },
      ],
      how: [`${$(v.uber)} × ${v.split}% and ${$(v.uber)} × ${100 - v.split}%`],
    }),
  },
  {
    id: "paid-off",
    group: "Uber and earnings",
    title: "Paid off, earned back, real cost",
    intro: "The three numbers at the top of the Money page.",
    fields: [
      f("down", "Down payment", "$", (d) => d.down),
      f("count", "Bank payments made", "", (d) => d.paidCount),
      f("payment", "Bank payment", "$", (d) => d.payment),
      f("uber", "Uber earnings so far", "$", (d) => d.uberTotal),
      f("split", "Share of Uber to the goal", "%", (d) => d.split),
      f("gas", "Gas saved so far", "$", (d) => d.gasSavedTotal),
      f("total", "Whole car cost (price + interest)", "$", (d) => d.goalTotal),
    ],
    run: (v) => {
      const paid = v.down + v.count * v.payment;
      const back = (v.uber * v.split) / 100 + v.gas;
      return {
        lines: [
          { label: "Paid off", value: $(paid), strong: true },
          { label: "Share of the whole cost", value: v.total > 0 ? pct((paid / v.total) * 100) : "–" },
          { label: "Left to pay", value: $(Math.max(0, v.total - paid)) },
          { label: "Earned back by the car", value: $(back), tone: "good" },
          { label: "Real cost to you so far", value: $(paid - back) },
        ],
        how: [
          `Paid off = ${$(v.down)} + ${v.count} × ${$(v.payment)} = ${$(paid)}`,
          `Earned back = ${$(v.uber)} × ${v.split}% + ${$(v.gas)} gas = ${$(back)}`,
          `Real cost = ${$(paid)} − ${$(back)}`,
        ],
      };
    },
  },
  {
    id: "covers",
    group: "Uber and earnings",
    title: "How much of the payment the car covers",
    intro: "Earned back each month compared with the bank payment.",
    fields: [
      f("uber", "Uber", "$ a month", (d) => d.uberMonthly),
      f("split", "Share of Uber to the goal", "%", (d) => d.split),
      f("gas", "Gas saved", "$ a month", (d) => d.gasMonthly),
      f("payment", "Bank payment", "$ a month", (d) => d.payment),
    ],
    run: (v) => {
      const back = (v.uber * v.split) / 100 + v.gas;
      const share = v.payment > 0 ? (back / v.payment) * 100 : 0;
      return {
        lines: [
          { label: "Car earns back", value: `${$(back)} a month` },
          { label: "Covers of each payment", value: pct(share), strong: true, tone: share >= 100 ? "good" : "warn" },
          share >= 100
            ? { label: "Left over each month", value: $(back - v.payment), tone: "good" }
            : { label: "From your own pocket", value: `${$(v.payment - back)} a month` },
          { label: "Uber needed to cover it all", value: v.split > 0 ? `${$0(Math.max(0, (v.payment - v.gas) / (v.split / 100)))} a month` : "–" },
        ],
        how: [`(${$(v.uber)} × ${v.split}% + ${$(v.gas)}) ÷ ${$(v.payment)}`],
      };
    },
  },
  {
    id: "hourly",
    group: "Uber and earnings",
    title: "Uber per hour and per km",
    intro: "What a shift really pays once electricity is taken off.",
    fields: [
      f("earned", "Earned", "$", () => 200),
      f("hours", "Hours online", "h", () => 8),
      f("km", "Kilometres driven", "km", () => 250),
      f("kwh100", "Energy use", "kWh/100 km", (d) => d.kwh100),
      f("rate", "Electricity", "$ a kWh", (d) => d.homeRate),
    ],
    run: (v) => {
      const elec = (v.km * v.kwh100 * v.rate) / 100;
      const net = v.earned - elec;
      return {
        lines: [
          { label: "Electricity used", value: $(elec) },
          { label: "Kept after electricity", value: $(net), strong: true },
          { label: "Per hour", value: v.hours > 0 ? $(net / v.hours) : "–" },
          { label: "Per km", value: v.km > 0 ? $(net / v.km) : "–" },
        ],
        how: [`Electricity = ${num(v.km, 0)} km × ${v.kwh100} kWh ÷ 100 × ${$(v.rate)}`],
      };
    },
  },

  // Driving
  {
    id: "gas-saved",
    group: "Driving and charging",
    title: "Gas saved over a distance",
    intro: "What the same kilometres would cost in the gas car, minus what the Tesla's electricity cost.",
    fields: [
      f("km", "Kilometres", "km", () => 1000),
      f("l100", "Gas car uses", "L/100 km", (d) => d.l100),
      f("gas", "Gas price", "$ a litre", (d) => d.gasPrice),
      f("kwh100", "Tesla uses", "kWh/100 km", (d) => d.kwh100),
      f("rate", "Electricity", "$ a kWh", (d) => d.homeRate),
    ],
    run: (v) => {
      const litres = (v.km * v.l100) / 100;
      const kwh = (v.km * v.kwh100) / 100;
      const gas = litres * v.gas;
      const elec = kwh * v.rate;
      return {
        lines: [
          { label: "Gas car", value: `${num(litres)} L = ${$(gas)}` },
          { label: "Tesla", value: `${num(kwh)} kWh = ${$(elec)}` },
          { label: "Saved", value: $(gas - elec), strong: true, tone: gas >= elec ? "good" : "warn" },
          { label: "Saved per 100 km", value: v.km > 0 ? $(((gas - elec) / v.km) * 100) : "–" },
        ],
        how: [
          `Gas = ${num(v.km, 0)} × ${v.l100} ÷ 100 × ${$(v.gas)}`,
          `Electricity = ${num(v.km, 0)} × ${v.kwh100} ÷ 100 × ${$(v.rate)}`,
        ],
      };
    },
  },
  {
    id: "charge-cost",
    group: "Driving and charging",
    title: "Cost of a charge",
    intro: "What a charge costs and how far it takes you.",
    fields: [
      f("kwh", "Energy added", "kWh", () => 40),
      f("rate", "Price", "$ a kWh", (d) => d.homeRate),
      f("kwh100", "Tesla uses", "kWh/100 km", (d) => d.kwh100),
    ],
    run: (v, d) => {
      const cost = v.kwh * v.rate;
      const range = v.kwh100 > 0 ? (v.kwh / v.kwh100) * 100 : 0;
      return {
        lines: [
          { label: "Cost", value: $(cost), strong: true },
          { label: "Range added", value: `${num(range, 0)} km` },
          { label: "Cost per 100 km", value: $(v.rate * v.kwh100) },
          { label: "Same charge at a fast charger", value: d.fastRate ? $(v.kwh * d.fastRate) : "–" },
        ],
        how: [`${num(v.kwh)} kWh × ${$(v.rate)} = ${$(cost)}`, `Range = ${num(v.kwh)} ÷ ${v.kwh100} × 100`],
      };
    },
  },
  {
    id: "landlord-bill",
    group: "Driving and charging",
    title: "Landlord electricity bill",
    intro: "What to pay the landlord for home charging.",
    fields: [
      f("kwh", "kWh charged at home", "kWh", () => 300),
      f("rate", "Landlord rate", "$ a kWh", (d) => d.homeRate),
    ],
    run: (v) => ({
      lines: [{ label: "Bill", value: $(v.kwh * v.rate), strong: true }],
      how: [`${num(v.kwh)} kWh × ${$(v.rate)}`],
    }),
  },
  {
    id: "cost-km",
    group: "Driving and charging",
    title: "Cost per kilometre",
    intro: "Everything the car has cost so far, spread over the kilometres driven.",
    fields: [
      f("cost", "Total cost so far", "$", (d) => d.costTotal),
      f("km", "Kilometres driven", "km", (d) => d.costKm),
      f("l100", "Gas car uses", "L/100 km", (d) => d.l100),
      f("gas", "Gas price", "$ a litre", (d) => d.gasPrice),
    ],
    run: (v) => {
      const perKm = v.km > 0 ? v.cost / v.km : 0;
      return {
        lines: [
          { label: "Per km", value: v.km > 0 ? $(perKm) : "–", strong: true },
          { label: "Per 100 km", value: v.km > 0 ? $(perKm * 100) : "–" },
          { label: "Gas alone in the gas car, per 100 km", value: $(v.l100 * v.gas) },
        ],
        how: [`${$(v.cost)} ÷ ${num(v.km, 0)} km`],
      };
    },
  },

  // Insurance
  {
    id: "insurance",
    group: "Insurance",
    title: "Insurance paid",
    intro: "Insurance comes out once a month (on the 18th). What it adds up to.",
    fields: [
      f("monthly", "Insurance", "$ a month", (d) => d.insurance),
      f("count", "Payments made", "", (d) => d.insuranceCount),
      f("years", "Loan length", "years", (d) => d.termYears),
    ],
    run: (v) => ({
      lines: [
        { label: "Paid so far", value: $(v.monthly * v.count), strong: true },
        { label: "A year", value: $(v.monthly * 12) },
        { label: `Over ${num(v.years)} years`, value: $(v.monthly * Math.round(v.years * 12)) },
      ],
      how: [`${$(v.monthly)} × ${v.count} payments`, `${$(v.monthly)} × 12 and × ${Math.round(v.years * 12)} months`],
    }),
  },

  // Jar
  {
    id: "fsd",
    group: "Jar and FSD",
    title: "Saving for FSD",
    intro: "How far the jar is from paying for FSD.",
    fields: [
      f("price", "FSD price", "$ a month", (d) => d.fsdPrice),
      f("months", "Months to save for", "", (d) => d.fsdMonths),
      f("jar", "In the jar now", "$", (d) => d.jar),
      f("uber", "Uber", "$ a month", (d) => d.uberMonthly),
      f("split", "Share of Uber to the goal", "%", (d) => d.split),
    ],
    run: (v) => {
      const need = v.price * v.months;
      const short = Math.max(0, need - v.jar);
      const perMonth = (v.uber * (100 - v.split)) / 100;
      return {
        lines: [
          { label: "Needed", value: $(need) },
          short > 0 ? { label: "Still short", value: $(short), strong: true, tone: "warn" } : { label: "Ready", value: "Yes", strong: true, tone: "good" },
          { label: "Jar grows by", value: `${$(perMonth)} a month` },
          { label: "Ready in", value: short === 0 ? "now" : perMonth > 0 ? span(Math.ceil(short / perMonth)) : "never" },
        ],
        how: [`${$(v.price)} × ${v.months} = ${$(need)}`, `Jar each month = ${$(v.uber)} × ${100 - v.split}%`],
      };
    },
  },
];

// Headed groups in the menu (design report 7.5), whatever the calculations were called before.
const GROUP_OF: Record<string, string> = {
  "loan-payment": "Loan",
  "loan-time": "Loan",
  "extra-payment": "Loan",
  "lump-once": "Loan",
  "uber-pocket": "Uber and side account",
  "side-account": "Uber and side account",
  "uber-needed": "Uber and side account",
  "put-aside": "Uber and side account",
  "uber-split": "Uber and side account",
  hourly: "Uber and side account",
  "paid-off": "Car costs",
  covers: "Car costs",
  "gas-saved": "Car costs",
  "cost-km": "Car costs",
  insurance: "Car costs",
  fsd: "Car costs",
  "charge-cost": "Charging",
  "landlord-bill": "Charging",
};
for (const c of CALCS) c.group = GROUP_OF[c.id] ?? c.group;

const ORDER = ["Loan", "Uber and side account", "Car costs", "Charging"];
const MENU_OPTIONS = [
  { value: "keypad", label: "Basic calculator (keypad)", group: "Basic" },
  ...CALCS.map((c) => ({ value: c.id, label: c.title, group: c.group })).sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group)),
];

// ---- the component ----
export function Calculator({ d }: { d: Defaults }) {
  const [id, setId] = useState("keypad");
  const calc = CALCS.find((c) => c.id === id);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("calc-tab");
      if (saved && (saved === "keypad" || CALCS.some((c) => c.id === saved))) setId(saved);
    } catch { /* The calculator still works without browser storage. */ }
  }, []);
  const pick = (v: string) => {
    setId(v);
    try {
      localStorage.setItem("calc-tab", v);
    } catch { /* The calculator still works without browser storage. */ }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="t-subhead text-text-2">Calculation</span>
        <SelectMenu label="Calculation" value={id} onChange={pick} options={MENU_OPTIONS} className="max-w-full sm:min-w-80" />
      </div>

      {calc ? <Form key={calc.id} calc={calc} d={d} /> : <Keypad />}
    </div>
  );
}

function Form({ calc, d }: { calc: Calc; d: Defaults }) {
  const start = useCallback(() => Object.fromEntries(calc.fields.map((x) => [x.key, String(x.value(d))])), [calc, d]);
  const [raw, setRaw] = useState<Record<string, string>>(start);
  const values = useMemo(
    () =>
      Object.fromEntries(
        calc.fields.map((x) => {
          const n = Number((raw[x.key] ?? "").replace(/[$,%\s]/g, ""));
          return [x.key, Number.isFinite(n) ? n : 0];
        }),
      ),
    [raw, calc],
  );
  const answer = useMemo(() => calc.run(values, d), [calc, values, d]);
  const baseId = useId();

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start" aria-label={calc.title}>
      <Card title={calc.title} subtitle={calc.intro}>
        <div className="space-y-3">
          {calc.fields.map((x) => (
            <div key={x.key} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-3">
              <label htmlFor={`${baseId}-${x.key}`} className="t-subhead">
                {x.label}
                {x.unit && <span className="ml-1 text-text-3">({x.unit})</span>}
              </label>
              <input
                id={`${baseId}-${x.key}`}
                inputMode="decimal"
                value={raw[x.key] ?? ""}
                onChange={(e) => setRaw((r) => ({ ...r, [x.key]: e.target.value }))}
                onFocus={(e) => e.target.select()}
                className={`${FIELD_BOX} text-right tabular-nums`}
              />
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setRaw(start())} className="press mt-3 min-h-11 rounded-[12px] px-2 t-subhead font-semibold text-champagne hover:bg-champagne/10">
          Reset to my numbers
        </button>
      </Card>

      <Card title="Answer" className="bg-surface-2">
        <dl className="space-y-2 tabular-nums" aria-live="polite">
          {answer.lines.map((l) => (
            <div key={l.label} className={`flex items-baseline justify-between gap-4 ${l.strong ? "border-y border-separator-strong py-2 t-title-2" : "t-subhead"}`}>
              <dt className={l.strong ? "" : "text-text-2"}>{l.label}</dt>
              <dd className={`shrink-0 text-right ${l.tone === "good" ? "text-good" : l.tone === "warn" ? "text-warn" : ""}`}>{l.value}</dd>
            </div>
          ))}
        </dl>
        {answer.table && (
          <div className="mt-4 border-t border-separator pt-3">
            <p className="t-subhead font-semibold">{answer.table.title}</p>
            <div className="mt-2 overflow-x-auto">
              <table className="t-subhead w-full tabular-nums">
                <thead>
                  <tr className="t-footnote text-left text-text-2">
                    {answer.table.head.map((h, i) => (
                      <th key={h} scope="col" className={`py-1 pr-3 font-normal ${i ? "text-right" : ""}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {answer.table.rows.map((r, ri) => (
                    <tr key={ri} className={`border-t border-separator ${answer.table!.mark === ri ? "font-semibold text-foreground" : ""}`}>
                      {r.map((c, i) => (
                        <td key={i} className={`py-1 pr-3 ${i ? "text-right" : ""}`}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="mt-4 border-t border-separator pt-3">
          <p className="t-subhead font-semibold">How it's worked out</p>
          <ul className="t-footnote mt-1 space-y-1 text-text-2">
            {answer.how.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </div>
      </Card>
    </section>
  );
}

// ---- a normal calculator ----
type OpKey = "+" | "−" | "×" | "÷";
const apply = (a: number, b: number, op: OpKey) => (op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : b === 0 ? NaN : a / b);
const show = (n: number) => {
  if (!Number.isFinite(n)) return "Error";
  const r = Math.round(n * 1e10) / 1e10;
  return Math.abs(r) >= 1e15 ? r.toExponential(6) : String(r);
};

function Keypad() {
  const [cur, setCur] = useState("0");
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState<OpKey | null>(null);
  const [fresh, setFresh] = useState(true); // next digit starts a new number
  const [tape, setTape] = useState<string[]>([]);

  const press = useCallback(
    (k: string) => {
      const n = Number(cur);
      if (/^\d$/.test(k)) {
        setCur((c) => (fresh || c === "0" || c === "Error" ? k : c.length < 16 ? c + k : c));
        setFresh(false);
      } else if (k === ".") {
        setCur((c) => (fresh || c === "Error" ? "0." : c.includes(".") ? c : c + "."));
        setFresh(false);
      } else if (k === "C") {
        setCur("0");
        setAcc(null);
        setOp(null);
        setFresh(true);
      } else if (k === "⌫") {
        if (!fresh) setCur((c) => (c.length > 1 ? c.slice(0, -1) : "0"));
      } else if (k === "±") {
        setCur((c) => (c === "0" ? c : c.startsWith("-") ? c.slice(1) : `-${c}`));
      } else if (k === "%") {
        // 200 + 10% = 220, like a desk calculator; alone, 10% = 0.1
        setCur(show(acc != null && (op === "+" || op === "−") ? (acc * n) / 100 : n / 100));
        setFresh(true);
      } else if (k === "+" || k === "−" || k === "×" || k === "÷") {
        if (acc != null && op && !fresh) {
          const r = apply(acc, n, op);
          setAcc(r);
          setCur(show(r));
        } else if (acc == null) setAcc(n);
        setOp(k);
        setFresh(true);
      } else if (k === "=") {
        if (acc == null || !op) return;
        const r = apply(acc, n, op);
        setTape((t) => [`${show(acc)} ${op} ${show(n)} = ${show(r)}`, ...t].slice(0, 8));
        setCur(show(r));
        setAcc(null);
        setOp(null);
        setFresh(true);
      }
    },
    [cur, acc, op, fresh],
  );

  useEffect(() => {
    const map: Record<string, string> = { "+": "+", "-": "−", "*": "×", x: "×", "/": "÷", Enter: "=", "=": "=", Backspace: "⌫", Escape: "C", Delete: "C", "%": "%", ".": ".", ",": "." };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = /^\d$/.test(e.key) ? e.key : map[e.key];
      if (!k) return;
      e.preventDefault();
      press(k);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  const keys = ["C", "⌫", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "±", "0", ".", "="];
  const pretty = (s: string) => {
    if (s === "Error" || s.includes("e")) return s;
    const [i, dec] = s.split(".");
    const neg = i.startsWith("-");
    const body = Number(neg ? i.slice(1) : i).toLocaleString("en-CA");
    return `${neg ? "−" : ""}${body}${dec != null ? `.${dec}` : ""}`;
  };

  return (
    <section className="grid gap-4 md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] md:items-start" aria-label="Basic calculator">
      <Card>
        <div className="mb-4 rounded-[12px] bg-surface-2 px-4 py-3 text-right">
          <div className="t-subhead h-5 text-text-2 tabular-nums">{acc != null && op ? `${pretty(show(acc))} ${op}` : ""}</div>
          <output aria-live="polite" className="t-display block truncate tabular-nums">
            {pretty(cur)}
          </output>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {keys.map((k) => {
            const isOp = "÷×−+".includes(k);
            const isEq = k === "=";
            return (
              <button
                key={k}
                type="button"
                onClick={() => press(k)}
                aria-label={{ "⌫": "Delete last digit", C: "Clear", "±": "Change sign", "÷": "Divide", "×": "Times", "−": "Minus", "+": "Plus", "=": "Equals", "%": "Percent" }[k] ?? k}
                className={`press h-16 rounded-[16px] t-title-2 tabular-nums ${
                  isEq
                    ? "bg-champagne text-on-accent hover:brightness-105"
                    : isOp
                      ? `${op === k && fresh ? "bg-champagne/30" : "bg-surface-3"} hover:brightness-110`
                      : "bg-surface-2 hover:bg-surface-3"
                }`}
              >
                {k}
              </button>
            );
          })}
        </div>
        <p className="t-caption mt-3 text-text-3">Your keyboard works too: numbers, + − * /, Enter, Backspace, Esc.</p>
      </Card>
      <Card title="History">
        {tape.length ? (
          <ul className="t-subhead space-y-1 tabular-nums text-text-2">
            {tape.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        ) : (
          <p className="t-subhead text-text-2">Calculations you finish with = show here.</p>
        )}
      </Card>
    </section>
  );
}
