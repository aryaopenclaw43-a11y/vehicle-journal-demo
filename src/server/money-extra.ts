import "server-only";

import { getChargingMonth } from "./charging";
import { getAllDrives } from "./drive-data";
import { read } from "./db";
import { getEarningRows } from "./uber";
import { getSettings, sNum, TZ, today } from "./journal-data";
import { loanSchedule } from "../lib/loan";
import { getMoneyPage } from "./money";

// New figures sit beside the old ones. Nothing here changes the loan, payoff, jar or savings maths; it reads them.

const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Whole years, months and days from one day to a later one. */
export function ymd(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  let years = ty - fy;
  let months = tm - fm;
  let days = td - fd;
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(ty, tm - 1, 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months, days };
}

export type Range = "3m" | "6m" | "year" | "all";

export async function getInsights(range: Range) {
  const p = await getMoneyPage();
  const h = p.home;
  const L = h.goal.loan;
  const now = today();
  const settings = await getSettings();

  // Item 51: payoff countdown at the current plan.
  const end = p.planner.withPlan.ok ? p.planner.withPlan.endDate : null;
  const bankEnd = p.planner.bankOnly.endDate;
  const countdown = end && end >= now ? { date: end, ...ymd(now, end) } : null;

  // Item 53: interest paid so far.
  const interest = { paid: L.paidSoFar, interest: L.interestSoFar, principal: L.principalSoFar };

  // Item 54: what the same km would have cost in gas, as a running total, next to the electricity actually used.
  const gasKey = h.basis.compare === "rav4" ? "rav4Gas" : "civicGas";
  let gasRun = 0;
  let elecRun = 0;
  const running = p.months.map((m) => {
    gasRun += m[gasKey];
    elecRun += m.electricity;
    return { month: m.month, gas: gasRun, elec: elecRun };
  });

  // Item 62: break-even. When gas savings plus Uber, net of insurance and electricity, add up to the car's price.
  const monthsElapsed = Math.max(h.goal.monthsElapsed, 1);
  const elecMonthly = p.costs.electricity / monthsElapsed;
  const netMonthly = p.planner.gasMonthly + p.planner.uberMonthly - p.costs.insuranceMonthly - elecMonthly;
  const remaining = L.priceTotal - h.contributions.total;
  const breakEven = {
    price: L.priceTotal,
    earned: h.contributions.total,
    netMonthly,
    insurance: p.costs.insuranceMonthly,
    electricity: elecMonthly,
    gas: p.planner.gasMonthly,
    uber: p.planner.uberMonthly,
    months: netMonthly > 0 ? Math.max(0, remaining / netMonthly) : null,
    date: null as string | null,
  };
  if (breakEven.months != null && breakEven.months < 1200) breakEven.date = addDays(now, Math.round(breakEven.months * 30.4375));

  // Item 55: all-in cost per km for a chosen period.
  const count = range === "3m" ? 3 : range === "6m" ? 6 : range === "year" ? 12 : p.months.length;
  const months = p.months.slice(-count);
  const from = months.length ? `${months[0].month}-01` : now;
  const km = months.reduce((s, m) => s + m.km, 0);
  const electricity = months.reduce((s, m) => s + m.electricity, 0);
  const sched = loanSchedule({ principal: L.principal, ratePct: L.ratePct, payment: L.payment, firstPayment: L.firstPayment });
  const loan = sched.filter((r) => r.date >= from && r.date <= now).reduce((s, r) => s + r.payment, 0);
  const insFirst = typeof h.inputs.settings.insurance_first_payment === "string" ? h.inputs.settings.insurance_first_payment : "2030-01-15";
  let insCount = 0;
  for (let i = 0; i < 400; i++) {
    const [y, m, d] = insFirst.split("-").map(Number);
    const t = m - 1 + i;
    const dy = y + Math.floor(t / 12);
    const dm = (t % 12) + 1;
    const dd = Math.min(d, new Date(Date.UTC(dy, dm, 0)).getUTCDate());
    const date = `${dy}-${String(dm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    if (date > now) break;
    if (date >= from) insCount++;
  }
  const [{ ex }] = await read<{ ex: number }>("select coalesce(sum(amount), 0)::float as ex from journal.expenses where spent_on between $1 and $2", [from, now]);
  const parts = { loan, insurance: insCount * p.costs.insuranceMonthly, electricity, expenses: ex };
  const total = parts.loan + parts.insurance + parts.electricity + parts.expenses;
  const cost = { from, km, total, perKm: km > 0 ? total / km : null, parts };

  // Item 61: resale value typed by hand, against what is still owed on the loan on that day.
  const estimates = await read<{ id: number; on_date: string; value: number; note: string | null }>("select id, on_date::text, value::float, note from journal.value_estimates order by on_date");
  const owed = (d: string) => {
    const last = [...sched].reverse().find((r) => r.date <= d);
    return last ? last.balance : L.principal;
  };
  const values = estimates.map((e) => ({ ...e, owed: owed(e.on_date), net: e.value - owed(e.on_date) }));

  // Item 64: FSD tracker. Months paid is typed in, and so is nothing else: there is no way to know FSD km from the data.
  const fsdPrice = sNum(settings, "fsd_month_price");
  const fsdMonths = sNum(settings, "fsd_months_paid", 0) ?? 0;

  return { now, countdown, bankEnd, interest, running, gasName: h.basis.carName, breakEven, cost, range, values, fsd: { price: fsdPrice, months: fsdMonths, total: fsdPrice != null ? fsdPrice * fsdMonths : null }, owedNow: L.balance };
}

// ---------- item 56: renewals ----------

export type Renewal = { id: number; label: string; due_on: string; amount: number | null; note: string | null };
export const getRenewals = () => read<Renewal>("select id, label, due_on::text, amount::float, note from journal.renewals order by due_on");
export async function renewalsDue(days = 30): Promise<{ label: string; due_on: string; left: number }[]> {
  const now = today();
  return (await getRenewals()).filter((r) => dayDiff(now, r.due_on) <= days).map((r) => ({ label: r.label, due_on: r.due_on, left: dayDiff(now, r.due_on) }));
}

// ---------- items 57 and 63: expense categories and budgets ----------

export const CATEGORY_LABELS: Record<string, string> = {
  tires: "Tires", washes: "Washes", parking: "Parking", repairs: "Repairs", insurance: "Insurance", other: "Other",
  winter_tires: "Winter tires", accessories: "Accessories", tint: "Window tint", maintenance: "Maintenance",
};

export async function getExpenseBreakdown() {
  const rows = await read<{ month: string; category: string; total: number }>(
    "select to_char(spent_on, 'YYYY-MM') as month, category, sum(amount)::float as total from journal.expenses group by 1, 2 order by 1",
  );
  const budgets = await read<{ category: string; monthly_cap: number }>("select category, monthly_cap::float from journal.budgets order by category");
  const thisMonth = today().slice(0, 7);
  const spent = new Map(rows.filter((r) => r.month === thisMonth).map((r) => [r.category, r.total]));
  const byCategory = new Map<string, number>();
  for (const r of rows) byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + r.total);
  const months = [...new Set(rows.map((r) => r.month))].sort();
  return {
    months: months.map((m) => ({ month: m, total: rows.filter((r) => r.month === m).reduce((s, r) => s + r.total, 0) })),
    byCategory: [...byCategory].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total),
    budgets: budgets.map((b) => ({ ...b, spent: spent.get(b.category) ?? 0 })),
    thisMonth,
  };
}

// ---------- item 59: monthly report ----------

export async function getMonthReport(month: string) {
  const [p, ch, entries, ex] = await Promise.all([
    getMoneyPage(),
    getChargingMonth(month),
    getEarningRows(),
    read<{ total: number }>("select coalesce(sum(amount), 0)::float as total from journal.expenses where to_char(spent_on, 'YYYY-MM') = $1", [month]),
  ]);
  const m = p.months.find((x) => x.month === month) ?? null;
  const from = `${month}-01`;
  const to = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  const earned = entries.reduce((s, e) => {
    const a = e.start > from ? e.start : from;
    const b = e.end < to ? e.end : to;
    return b < a ? s : s + ((e.amount + e.tips) * (dayDiff(a, b) + 1)) / (dayDiff(e.start, e.end) + 1);
  }, 0);
  const sched = loanSchedule({ principal: p.home.goal.loan.principal, ratePct: p.home.goal.loan.ratePct, payment: p.home.goal.loan.payment, firstPayment: p.home.goal.loan.firstPayment });
  const paidTo = sched.filter((r) => r.date <= to);
  const away = ch.away.reduce((s, c) => s + c.cost, 0);
  const key = p.home.basis.compare === "rav4" ? "savedRav4" : "savedCivic";
  return {
    month,
    km: m?.km ?? 0,
    earned,
    chargingBill: ch.bill,
    awayCost: away,
    expenses: ex[0]?.total ?? 0,
    loanBalance: paidTo.length ? paidTo[paidTo.length - 1].balance : p.home.goal.loan.principal,
    loanPaid: paidTo.reduce((s, r) => s + r.payment, 0),
    gasSaved: m ? m[key] : 0,
    carName: p.home.basis.carName,
  };
}

// ---------- item 60: year in review ----------

export async function getYearReview(year: number) {
  const [drives, entries, expenses, charged] = await Promise.all([
    getAllDrives(),
    getEarningRows(),
    read<{ total: number }>("select coalesce(sum(amount), 0)::float as total from journal.expenses where extract(year from spent_on) = $1", [year]),
    read<{ kwh: number; n: number }>(
      "select coalesce(sum(coalesce(charge_energy_used, charge_energy_added)), 0)::float as kwh, count(*)::int as n from charging_processes where extract(year from start_date at time zone 'utc' at time zone $2) = $1",
      [year, TZ],
    ),
  ]);
  const inYear = drives.filter((d) => Number(d.start.toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 4)) === year);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const earned = entries.reduce((s, e) => {
    const a = e.start > from ? e.start : from;
    const b = e.end < to ? e.end : to;
    return b < a ? s : s + ((e.amount + e.tips) * (dayDiff(a, b) + 1)) / (dayDiff(e.start, e.end) + 1);
  }, 0);
  const byDay = new Map<string, number>();
  const byMonth = new Map<string, number>();
  for (const d of inYear) {
    const day = d.start.toLocaleDateString("en-CA", { timeZone: TZ });
    byDay.set(day, (byDay.get(day) ?? 0) + d.km);
    byMonth.set(day.slice(0, 7), (byMonth.get(day.slice(0, 7)) ?? 0) + d.km);
  }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1])[0] ?? null;
  const longest = [...inYear].sort((a, b) => b.km - a.km)[0] ?? null;
  const eff = inYear.filter((d) => d.whKm != null).sort((a, b) => (a.whKm as number) - (b.whKm as number))[0] ?? null;
  return {
    year,
    km: inYear.reduce((s, d) => s + d.km, 0),
    drives: inYear.length,
    earned,
    expenses: expenses[0]?.total ?? 0,
    kwh: charged[0]?.kwh ?? 0,
    charges: charged[0]?.n ?? 0,
    busiestDay: top(byDay),
    bestMonth: top(byMonth),
    longest: longest ? { id: longest.id, km: longest.km, to: longest.to } : null,
    efficient: eff ? { id: eff.id, whKm: eff.whKm as number } : null,
  };
}
