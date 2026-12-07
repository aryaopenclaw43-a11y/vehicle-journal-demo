import "server-only";

import { addMonths, loanSchedule, loanSummary } from "@/lib/loan";
import { paymentFor, simulate, uberNeededFor } from "@/lib/planner";

import {
  type Charge,
  type CostBook,
  chargeCost,
  type DayKm,
  getCostBook,
  getCharges,
  getDailyKm,
  getEarnings,
  getExpenses,
  getHomeEnergy,
  getPrices,
  getSettings,
  getUberKmByDay,
  type Prices,
  type Settings,
  sNum,
  sStr,
  today,
} from "./journal-data";

const DAYS_PER_MONTH = 30.4375;

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
function addDays(day: string, n: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
/** Last day of a YYYY-MM month. */
function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** Electricity per km at the wall, and what one kWh cost on average. */
function weekStart(r: { from: string; note: string | null } | null): string | null {
  if (!r) return null;
  if (!r.note?.startsWith("NRCan")) return r.from;
  const d = new Date(`${r.from}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 6);
  return d.toISOString().slice(0, 10);
}

export function energyModel(days: DayKm[], charges: Charge[], prices: Prices, settings: Settings, book?: CostBook) {
  const kwh = charges.reduce((s, c) => s + c.used, 0);
  const km = days.reduce((s, d) => s + d.recorded, 0);
  const fallback = (sNum(settings, "wall_kwh_per_100km", 18.3) ?? 18.3) / 100;
  // Needs a decent sample before trusting it.
  const wallKwhPerKm = km >= 300 && kwh > 0 ? kwh / km : fallback;
  const cost = charges.reduce((s, c) => s + chargeCost(c, prices, book).cost, 0);
  const avgRate = kwh > 0 ? cost / kwh : (prices.latest.landlord?.price ?? 0);
  return { wallKwhPerKm, avgRate, measured: km >= 300 && kwh > 0, sampleKm: km, sampleKwh: kwh };
}

export type DayMoney = { day: string; km: number; gasCost: number; elecCost: number; saved: number };

export function dailyMoney(days: DayKm[], model: ReturnType<typeof energyModel>, prices: Prices, l100: number): DayMoney[] {
  return days.map((d) => {
    const km = d.recorded + d.unrecorded;
    const gasCost = km * (l100 / 100) * (prices.on("gas", d.day) ?? 0);
    const elecCost = km * model.wallKwhPerKm * model.avgRate;
    return { day: d.day, km, gasCost, elecCost, saved: gasCost - elecCost };
  });
}

/** Spreads an earnings entry evenly over its days and returns the part inside [from, to]. */
function earningsIn(e: { start: string; end: string; amount: number }, from: string, to: string) {
  const span = daysBetween(e.start, e.end) + 1;
  const a = e.start > from ? e.start : from;
  const b = e.end < to ? e.end : to;
  if (b < a) return 0;
  return (e.amount * (daysBetween(a, b) + 1)) / span;
}


const sum = <T>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0);

/** Everything the money numbers are made from, loaded once per request. */
async function loadMoneyData() {
  const [settings, prices, days, charges, earnings, expenses, uberKm, book, entered] = await Promise.all([
    getSettings(),
    getPrices(),
    getDailyKm(),
    getCharges(),
    getEarnings(),
    getExpenses(),
    getUberKmByDay(),
    getCostBook(),
    getHomeEnergy(),
  ]);
  const model = energyModel(days, charges, prices, settings, book);
  return { settings, prices, days, charges, earnings, expenses, uberKm, book, model, entered };
}
type MoneyData = Awaited<ReturnType<typeof loadMoneyData>>;

function computeHome(data: MoneyData) {
  const { settings, prices, days, charges, earnings, expenses, uberKm, model, entered } = data;
  const now = today();
  const monthStart = `${now.slice(0, 7)}-01`;
  // Goal = the car's full cost: price with tax and freight + every dollar of loan interest.
  const priceTotal = sNum(settings, "car_price_total", 34_900) ?? 34_900;
  const down = sNum(settings, "down_payment", 0) ?? 0;
  const loanInput = {
    principal: Math.max(0, priceTotal - down),
    ratePct: sNum(settings, "loan_rate_pct", 0) ?? 0,
    payment: sNum(settings, "loan_payment_month", 615) ?? 615,
    firstPayment: sStr(settings, "loan_first_payment", "2030-02-01"),
  };
  const loan = loanSummary(loanInput, now);
  const goal = priceTotal + loan.totalInterest;
  const term = loan.months || 96;
  const split = (sNum(settings, "split_payoff_pct", 60) ?? 60) / 100;
  const start = sStr(settings, "goal_start_date", "2030-01-01");
  const compare = sStr(settings, "compare_default", "civic");
  const l100 = (compare === "rav4" ? sNum(settings, "compare_rav4_l100", 6.4) : sNum(settings, "compare_civic_l100", 5.2)) ?? 5.2;
  const carName = compare === "rav4" ? "RAV4 Hybrid" : "Civic Hybrid";

  const money = dailyMoney(days, model, prices, l100);

  // Contributions = Uber earnings + gas saved, from the goal start.
  const inRange = (from: string, to: string) => {
    const m = money.filter((d) => d.day >= from && d.day <= to);
    const gasSaved = sum(m, (d) => d.saved);
    const uber = sum(earnings, (e) => earningsIn(e, from, to));
    return { gasSaved, uber, total: gasSaved + uber, km: sum(m, (d) => d.km) };
  };
  const all = inRange(start, now);
  const expensesTotal = sum(expenses, (e) => e.amount);

  // Paid off = real money you put in: the down payment and every bank payment, at 100%.
  const paidOff = down + loan.paidSoFar;
  // Earned back = what the car gave you in return: the goal share of Uber earnings plus all gas saved.
  // The rest of Uber goes to the jar. Gas saved is not split.
  const earnedOf = (r: { uber: number; gasSaved: number }) => r.uber * split + r.gasSaved;
  const earnedBack = earnedOf(all);
  const jar = all.uber * (1 - split) - expensesTotal;

  // Pace of earning back: the last 90 days (or since the start, if shorter).
  const paceFrom = daysBetween(start, now) > 90 ? addDays(now, -89) : start;
  const paceDays = daysBetween(paceFrom, now) + 1;
  const paceMonthly = earnedOf(inRange(paceFrom, now)) / (paceDays / DAYS_PER_MONTH);
  // Uber and gas per month on their own, for the payoff planner. Uber counts from when Uber started.
  // Pace over the days your entries actually cover (last 90 days), so a week not entered yet doesn't drag it down.
  const recent = earnings.filter((e) => e.end >= paceFrom);
  const coverFrom = recent.reduce((a, e) => (e.start < a ? e.start : a), now);
  const coverTo = recent.reduce((a, e) => (e.end > a ? e.end : a), paceFrom);
  const coverStart = coverFrom > paceFrom ? coverFrom : paceFrom;
  const uberPaceMonthly = recent.length
    ? inRange(coverStart, coverTo).uber / ((daysBetween(coverStart, coverTo) + 1) / DAYS_PER_MONTH)
    : 0;
  const gasPaceMonthly = inRange(paceFrom, now).gasSaved / (paceDays / DAYS_PER_MONTH);
  const remaining = Math.max(0, goal - paidOff);
  const projected = loan.lastPayment?.date ?? null;

  const neededMonthly = goal / term;
  const monthsElapsed = (daysBetween(start, now) + 1) / DAYS_PER_MONTH;

  // FSD: affordable when the jar covers the months you want.
  const fsdPrice = sNum(settings, "fsd_month_price");
  const fsdGoalMonths = sNum(settings, "fsd_goal_months", 2) ?? 2;
  const fsdMonths = fsdPrice && fsdPrice > 0 ? Math.max(0, Math.floor(jar / fsdPrice)) : null;
  const fsdNeeded = fsdPrice ? fsdPrice * fsdGoalMonths : null;

  // This month
  const month = inRange(monthStart, now);
  const homeThisMonth = charges.filter((c) => c.atHome && c.day >= monthStart && c.day <= now);
  // Plus home kWh entered by hand (Tesla app) for days TeslaMate missed, same as the Charging page.
  const enteredThisMonth = entered.filter((e) => e.end.slice(0, 7) === now.slice(0, 7));
  const landlordKwh = sum(homeThisMonth, (c) => c.used) + sum(enteredThisMonth, (e) => e.kwh);
  const landlordBill =
    sum(homeThisMonth, (c) => c.used * (prices.on("landlord", c.day) ?? 0)) +
    sum(enteredThisMonth, (e) => e.kwh * (prices.on("landlord", e.end) ?? 0));
  const uberKmMonth = sum(uberKm.filter((u) => u.day >= monthStart), (u) => u.km);
  const offlineMonth = sum(days.filter((d) => d.day >= monthStart), (d) => d.offline);

  return {
    asOf: now,
    /** Raw inputs, so pages can put an edit button next to each one. */
    inputs: {
      settings,
      gas: prices.on("gas", now),
      landlord: prices.on("landlord", now),
      fast: prices.on("fast", now),
      hydro: prices.on("hydro", now),
    },
    goal: {
      total: goal,
      term,
      start,
      paidOff,
      remaining,
      pct: goal > 0 ? paidOff / goal : 0,
      projected,
      paceMonthly,
      neededMonthly,
      monthsElapsed,
      earnedBack,
      uberPaceMonthly,
      gasPaceMonthly,
      uberThisMonth: inRange(monthStart, now).uber,
      /** What the car has really cost you so far, after what it earned back. */
      outOfPocket: paidOff - earnedBack,
      note: `The goal is the car's full cost: $${priceTotal.toLocaleString("en-CA")} with tax and freight, plus $${Math.round(loan.totalInterest).toLocaleString("en-CA")} of loan interest at ${loanInput.ratePct}%.`,
      loan: { ...loan, ...loanInput, down, priceTotal, priceBeforeTax: sNum(settings, "car_price_before_tax") },
    },
    contributions: { total: all.total, gasSaved: all.gasSaved, uber: all.uber, split, km: all.km },
    jar: { balance: jar, expensesTotal, fsdPrice, fsdMonths, fsdGoalMonths, fsdNeeded, fsdReady: fsdNeeded != null && jar >= fsdNeeded },
    month: {
      label: new Date(`${monthStart}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", timeZone: "UTC" }),
      km: month.km,
      unrecordedKm: offlineMonth,
      uberKm: uberKmMonth,
      landlordBill,
      landlordKwh,
      landlordRate: prices.on("landlord", now),
      gasSaved: month.gasSaved,
    },
    basis: {
      carName,
      compare,
      l100,
      gasPrice: prices.on("gas", now),
      gasNote: prices.latest.gas?.note ?? null,
      // NRCan labels a week by the Tuesday it ends. Show the day the week began, never a date after today.
      gasFrom: weekStart(prices.rowOn("gas", now)),
      landlordNote: prices.latest.landlord?.note ?? null,
      wallKwhPer100: model.wallKwhPerKm * 100,
      measured: model.measured,
      avgRate: model.avgRate,
      elecPerKm: model.wallKwhPerKm * model.avgRate,
    },
  };
}

export async function getHomeMoney() {
  return computeHome(await loadMoneyData());
}
export type HomeMoney = ReturnType<typeof computeHome>;

/** Period totals using the Money page's daily model and scheduled payments. */
export async function getMoneyPeriod(from: string, to: string) {
  const data = await loadMoneyData();
  return moneyPeriod(data, from, to);
}

export async function getMoneyPeriods(periods: { from: string; to: string }[]) {
  const data = await loadMoneyData();
  return periods.map(({ from, to }) => moneyPeriod(data, from, to));
}

function moneyPeriod(data: MoneyData, from: string, to: string) {
  const home = computeHome(data);
  const start = from > home.goal.start ? from : home.goal.start;
  const days = dailyMoney(data.days, data.model, data.prices, home.basis.l100).filter((row) => row.day >= start && row.day <= to);
  const loan = home.goal.loan;
  const insuranceFirst = sStr(data.settings, "insurance_first_payment", "2030-01-15");
  let insuranceCount = 0;
  for (let i = 0; i < 1200; i++) {
    const day = addMonths(insuranceFirst, i);
    if (day > to) break;
    if (day >= from) insuranceCount++;
  }
  const expenses = data.expenses.filter((row) => row.day >= from && row.day <= to);
  return {
    compareCar: home.basis.carName,
    km: sum(days, (row) => row.km),
    gas: sum(days, (row) => row.gasCost),
    electricity: sum(days, (row) => row.elecCost),
    saved: sum(days, (row) => row.saved),
    insurance: insuranceCount * (sNum(data.settings, "insurance_month", 187) ?? 187),
    payments: sum(loanSchedule(loan).filter((row) => row.date >= from && row.date <= to), (row) => row.payment),
    down: home.goal.start >= from && home.goal.start <= to ? loan.down : 0,
    expenses,
  };
}

export async function getMonthBreakEven() {
  const data = await loadMoneyData();
  const home = computeHome(data);
  const lastMonth = home.asOf.slice(0, 7);
  const firstMonth = home.goal.start.slice(0, 7);
  const days = new Map(dailyMoney(data.days, data.model, data.prices, home.basis.l100).map((row) => [row.day, row]));
  const rows = [];
  for (let n = 0; n < 12; n++) {
    const start = addMonths(`${lastMonth}-01`, -n);
    if (start.slice(0, 7) < firstMonth) break;
    const from = start < home.goal.start ? home.goal.start : start;
    const end = monthEnd(start.slice(0, 7));
    const to = end > home.asOf ? home.asOf : end;
    const known = moneyPeriod(data, from, to);
    const scheduled = n === 0 ? moneyPeriod(data, from, end) : known;
    const cost = scheduled.payments + scheduled.insurance + known.electricity + sum(known.expenses, (entry) => entry.amount);
    let total = 0;
    let reached: string | null = null;
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const earn = sum(data.earnings, (entry) => earningsIn(entry, day, day));
      total += earn * home.contributions.split + (days.get(day)?.saved ?? 0);
      if (!reached && cost > 0 && total >= cost) reached = day;
    }
    const elapsed = daysBetween(from, to) + 1;
    const remaining = daysBetween(to, end);
    const pace = elapsed >= 7 && total > 0 ? total / elapsed : 0;
    const moreDays = pace > 0 ? Math.ceil((cost - total) / pace) : Infinity;
    rows.push({ month: start, reached, cost, total, projected: n === 0 && !reached && moreDays > 0 && moreDays <= remaining ? addDays(to, moreDays) : null });
  }
  return rows;
}

/** Everything on the Money page: the home numbers plus month-by-month detail, costs and the entry lists. */
export async function getMoneyPage() {
  const data = await loadMoneyData();
  const home = computeHome(data);
  const { settings, prices, days, model, earnings, expenses, uberKm } = data;
  const start = home.goal.start;
  const now = home.asOf;

  const civicL = sNum(settings, "compare_civic_l100", 5.2) ?? 5.2;
  const rav4L = sNum(settings, "compare_rav4_l100", 6.4) ?? 6.4;
  const civic = dailyMoney(days, model, prices, civicL);
  const rav4 = dailyMoney(days, model, prices, rav4L);

  // Month by month since the goal started.
  const monthKeys = [...new Set(civic.filter((d) => d.day >= start).map((d) => d.day.slice(0, 7)))].sort();
  const months = monthKeys.map((m) => {
    const c = civic.filter((d) => d.day >= start && d.day.startsWith(m));
    const r = rav4.filter((d) => d.day >= start && d.day.startsWith(m));
    const from = `${m}-01` < start ? start : `${m}-01`;
    const to = monthEnd(m);
    const offline = days.filter((d) => d.day >= start && d.day.startsWith(m)).reduce((s, d) => s + d.offline, 0);
    return {
      month: m,
      km: sum(c, (d) => d.km),
      offlineKm: offline,
      electricity: sum(c, (d) => d.elecCost),
      civicGas: sum(c, (d) => d.gasCost),
      rav4Gas: sum(r, (d) => d.gasCost),
      savedCivic: sum(c, (d) => d.saved),
      savedRav4: sum(r, (d) => d.saved),
      uber: sum(earnings, (e) => earningsIn(e, from, to < now ? to : now)),
    };
  });

  // Costs since purchase.
  // "Paid" = real money out: down payment, loan payments made, insurance, electricity, expenses.
  // "Spread" = the car's full cost spread evenly over the loan, for a fair cost per km (a down payment
  // counted all at once would make the first months look very expensive).
  const loan = home.goal.loan;
  const carMonthly = home.goal.neededMonthly;
  const insurance = sNum(settings, "insurance_month", 187) ?? 187;
  const elapsed = home.goal.monthsElapsed;
  // Insurance comes out on the same day each month (the 18th): count each payment once its day arrives.
  const insuranceFirst = sStr(settings, "insurance_first_payment", "2030-01-15");
  let insuranceCount = 0;
  while (insuranceCount < 1200 && addMonths(insuranceFirst, insuranceCount) <= now) insuranceCount++;
  const insurancePaid = insurance * insuranceCount;
  const insuranceNext = addMonths(insuranceFirst, insuranceCount);
  const electricity = sum(civic.filter((d) => d.day >= start), (d) => d.elecCost);
  const expensesTotal = home.jar.expensesTotal;
  const kmSince = home.contributions.km;
  const costs = {
    down: loan.down,
    paymentsMade: loan.paidSoFar,
    paymentsCount: loan.paidCount,
    payment: loan.payment,
    interestSoFar: loan.interestSoFar,
    principalSoFar: loan.principalSoFar,
    insurance: insurancePaid,
    insuranceMonthly: insurance,
    insuranceCount,
    insuranceNext,
    electricity,
    expenses: expensesTotal,
    paidTotal: loan.down + loan.paidSoFar + insurancePaid + electricity + expensesTotal,
    spreadTotal: carMonthly * elapsed + insurancePaid + electricity + expensesTotal,
    carMonthly,
    km: kmSince,
  };
  const resale = sNum(settings, "resale_estimate");
  const termMonths = home.goal.term;
  const kmPerMonth = elapsed > 0 ? kmSince / elapsed : 0;
  const lifetime =
    resale != null && kmPerMonth > 0
      ? {
          resale,
          months: termMonths,
          km: kmPerMonth * termMonths,
          cost: home.goal.total + insurance * termMonths + (electricity / Math.max(kmSince, 1)) * kmPerMonth * termMonths + expensesTotal - resale,
        }
      : null;

  // Payoff planner: finish in N years by saving part of Uber in a side account and paying lump sums.
  const g = home.goal;
  const years = sNum(settings, "plan_years", 5) ?? 5;
  const planBase = {
    balance: loan.balance,
    ratePct: loan.ratePct,
    payment: loan.payment,
    nextDate: loan.next?.date ?? now,
    savePct: sNum(settings, "plan_save_pct", 80) ?? 80,
    lumpSum: sNum(settings, "plan_lump_sum", 5000) ?? 5000,
    gasMonthly: Math.round(g.gasPaceMonthly),
  };
  const uberSetting = sNum(settings, "plan_uber_month");
  const uberMonthly = uberSetting ?? Math.round(g.uberPaceMonthly / 10) * 10;
  const targetMonths = Math.max(1, Math.round(years * 12) - loan.paidCount);
  const bankOnly = simulate({ ...planBase, gasMonthly: 0, uberMonthly: 0 });
  const withPlan = simulate({ ...planBase, uberMonthly });
  const uberFor5 = uberNeededFor(planBase, targetMonths);
  const planner = {
    ...planBase,
    years,
    uberMonthly,
    uberFromSetting: uberSetting != null,
    uberPace: g.uberPaceMonthly,
    uberThisMonth: g.uberThisMonth,
    gasThisMonth: home.month.gasSaved,
    monthLabel: home.month.label,
    split: home.contributions.split,
    targetMonths,
    targetDate: addMonths(planBase.nextDate, targetMonths - 1),
    paidCount: loan.paidCount,
    bankOnly,
    withPlan,
    uberFor5,
    paymentFor5: paymentFor(loan.balance, loan.ratePct, targetMonths),
    // Uber that makes the car pay the whole 5-year plan by itself: gas + saved share of Uber ≥ the 5-year payment.
    uberForFreeCar: Math.ceil(Math.max(0, (paymentFor(loan.balance, loan.ratePct, targetMonths) - g.gasPaceMonthly) / Math.max(planBase.savePct / 100, 0.01)) / 10) * 10,
  };

  // Uber per km and per hour, from drives tagged Uber (tagging arrives with the trips section).
  const uberKmTotal = sum(uberKm, (u) => u.km);
  const uberHours = sum(uberKm, (u) => u.minutes) / 60;

  return {
    home,
    months,
    costs,
    lifetime,
    planner,
    uber: {
      total: home.contributions.uber,
      km: uberKmTotal,
      hours: uberHours,
      // No earnings entered yet means "unknown", not $0 a km.
      perKm: uberKmTotal > 0 && home.contributions.uber > 0 ? home.contributions.uber / uberKmTotal : null,
      perHour: uberHours > 0 && home.contributions.uber > 0 ? home.contributions.uber / uberHours : null,
    },
    compare: { civicL, rav4L },
    earnings: [...earnings].reverse(),
    expenses: [...expenses].reverse(),
  };
}
export type MoneyPage = Awaited<ReturnType<typeof getMoneyPage>>;
