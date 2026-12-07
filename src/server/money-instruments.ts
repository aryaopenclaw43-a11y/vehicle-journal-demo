import "server-only";

import { BLOCKS, bestHours, WEEKDAYS } from "@/lib/earn";
import { addMonths, loanSchedule } from "@/lib/loan";
import { type PlanStep, simulate } from "@/lib/planner";
import { offsetDay, validDay } from "@/lib/timeline";

import { getChargingMonth } from "./charging";
import { read } from "./db";
import { loadEarn, WEAR_DEFAULT_CENTS } from "./earn-insights";
import { getToday } from "./home";
import { chargeCost, getCharges, getCostBook, getPrices, getSettings, sNum, TZ, today } from "./journal-data";
import { getHomeMoney, getMoneyPage, getMoneyPeriod, getMoneyPeriods, getMonthBreakEven } from "./money";
import { sampleEvenings } from "./playground";
import { getEarningRows, getShifts } from "./uber";

export async function getMeter() {
  const day = today();
  const [home, stats, period, settings, charges, prices, costBook] = await Promise.all([
    getHomeMoney(),
    getToday(),
    getMoneyPeriod(day, day),
    getSettings(),
    getCharges(),
    getPrices(),
    getCostBook(),
  ]);
  const days = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();
  const loan = home.goal.loan.payment / days;
  const insurance = (sNum(settings, "insurance_month", 187) ?? 187) / days;
  const energy = charges
    .filter((charge) => charge.day === day)
    .reduce((sum, charge) => sum + chargeCost(charge, prices, costBook).cost, 0);
  const wear = (stats.km * (sNum(settings, "wear_cents_per_km", WEAR_DEFAULT_CENTS) ?? WEAR_DEFAULT_CENTS)) / 100;
  const uber = stats.earned * home.contributions.split;
  return {
    loan,
    insurance,
    energy,
    wear,
    uber,
    gas: period.saved,
    net: uber + period.saved - loan - insurance - energy - wear,
  };
}

export async function getFuture(rate?: number) {
  const money = await getMoneyPage();
  const plan = money.planner;
  const steps: PlanStep[] = [];
  const base = simulate(plan, (step) => steps.push(step));
  const loweredGas =
    money.home.contributions.km > 0 && money.home.inputs.gas != null
      ? Math.max(
          0,
          plan.gasMonthly -
            Math.max(
              0,
              plan.gasMonthly +
                (money.home.basis.elecPerKm * money.home.contributions.km) / Math.max(1, money.home.goal.monthsElapsed),
            ) *
              0.2,
        )
      : null;
  const cases = [
    {
      label: "Two months without Uber",
      note: "First two monthly Uber inputs are zero.",
      result: simulate({ ...plan, uberOverrides: [0, 0] }),
    },
    {
      label: "$1,200 repair",
      note: "The side account starts with a $1,200 debit.",
      result: simulate({ ...plan, initialSide: -1200 }),
    },
    {
      label: "Rate two points higher",
      note: "Future payments use a rate two percentage points higher.",
      result: simulate({ ...plan, ratePct: plan.ratePct + 2 }),
    },
    {
      label: "Gas price falls 20%",
      note: "Estimated gas cost falls while estimated electricity cost stays the same.",
      result: loweredGas == null ? null : simulate({ ...plan, gasMonthly: loweredGas }),
    },
  ];
  const noLumps = simulate({ ...plan, savePct: 0, gasMonthly: 0 });
  const comparisons = [
    {
      label: "Never drove Uber",
      note: "Future Uber contributions set to zero. Current balance is retained.",
      result: simulate({ ...plan, uberMonthly: 0 }),
    },
    {
      label: "No future lump sums",
      note: "The existing balance is paid down with scheduled payments alone.",
      result: noLumps,
    },
  ];
  return {
    date: money.home.asOf,
    base,
    cases,
    comparisons,
    noLumps,
    rate: rate ?? plan.ratePct,
    alternate: rate == null ? null : simulate({ ...plan, ratePct: rate }),
    principal: money.home.goal.loan.principal,
    currentBalance: plan.balance,
    instalments: loanSchedule(money.home.goal.loan).filter((step) => step.date <= money.home.asOf),
    steps: steps
      .filter(
        (step, i) =>
          i === 0 ||
          i === steps.length - 1 ||
          step.lump > 0 ||
          step.date.slice(5, 7) === "01" ||
          (steps[i - 1].balance > money.home.goal.loan.principal / 2 &&
            step.balance <= money.home.goal.loan.principal / 2),
      )
      .slice(0, 30),
    interestSaved: base.ok && noLumps.ok ? Math.max(0, noLumps.interest - base.interest) : null,
    comparisonCar: {
      name: money.home.basis.carName,
      fuel: money.months.reduce(
        (sum, row) => sum + (money.home.basis.compare === "rav4" ? row.rav4Gas : row.civicGas),
        0,
      ),
    },
    fastRate: money.home.inputs.fast,
    recordedWallEnergy: await getCharges().then((charges) => charges.reduce((sum, charge) => sum + charge.used, 0)),
    scales: {
      payment: plan.payment,
      insurance: sNum(money.home.inputs.settings, "insurance_month", 187) ?? 187,
      electricity: money.months.find((row) => row.month === money.home.asOf.slice(0, 7))?.electricity ?? null,
      uber: money.home.goal.uberThisMonth * money.home.contributions.split,
      saved: money.home.month.gasSaved,
    },
    jar: money.home.jar.balance,
  };
}

export async function getRealCost() {
  const home = await getHomeMoney();
  const month = `${home.asOf.slice(0, 7)}-01`;
  const months: { day: string; end: string; complete: boolean }[] = [];
  for (let n = 0; n < 12; n++) {
    const day = addMonths(month, -n);
    const end = offsetDay(addMonths(day, 1), -1);
    if (end < home.goal.start) break;
    months.push({ day, end: n === 0 ? home.asOf : end, complete: day >= home.goal.start && n > 0 });
  }
  const results = await getMoneyPeriods(months.map(({ day, end }) => ({ from: day, to: end })));
  const rows = months.map(({ day, complete }, index) => {
    const result = results[index];
    const expenses = result.expenses.reduce((sum, entry) => sum + entry.amount, 0);
    const total = result.payments + result.insurance + result.electricity + expenses;
    return {
      day,
      complete,
      total,
      km: result.km,
      loan: result.payments,
      insurance: result.insurance,
      energy: result.electricity,
      expenses,
    };
  });
  const complete = rows.filter((row) => row.complete && row.km > 0);
  const average = complete.length ? complete.reduce((sum, row) => sum + row.total, 0) / complete.length : null;
  const [breaks, priceWeeks, prices] = await Promise.all([
    getMonthBreakEven(),
    read<{ day: string }>(
      "select distinct effective_from::text as day from journal.price_history where kind='gas' and note like 'NRCan%' and effective_from between $1 and $2 order by day desc limit 15",
      [home.goal.start, home.asOf],
    ),
    getPrices(),
  ]);
  const gasWeeks = await getMoneyPeriods(priceWeeks.map(({ day }) => ({ from: offsetDay(day, -6), to: day })));
  return {
    rows,
    average,
    jar: home.jar.balance,
    months: average && average > 0 ? Math.max(0, home.jar.balance) / average : null,
    count: complete.length,
    breaks,
    gas: priceWeeks.map(({ day }, i) => ({ day, price: prices.on("gas", day), saved: gasWeeks[i].saved })),
  };
}

export async function recordedForecastMonths() {
  const p = await getMoneyPage();
  const current = `${p.home.asOf.slice(0, 7)}-01`;
  const months = await getChargingMonth();
  return Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      const month = addMonths(current, i + 1);
      const previous = addMonths(month, -12).slice(0, 7);
      const row = p.months.find((m) => m.month === previous && m.km > 0 && `${m.month}-01` >= p.home.goal.start);
      const charging = row && months.months.includes(previous) ? await getChargingMonth(previous) : null;
      return {
        month,
        previous,
        sample:
          row && charging
            ? {
                km: row.km,
                kwh: charging.homeKwh,
                bill: charging.bill,
                uber: row.uber,
                gas: p.home.basis.compare === "rav4" ? row.savedRav4 : row.savedCivic,
              }
            : null,
      };
    }),
  );
}

export async function getTarget(amount: number | null, by: string | null) {
  if (
    amount == null ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !by ||
    !validDay(by) ||
    by < today() ||
    by > offsetDay(today(), 365)
  )
    return null;
  const [earn, shifts, entries, home] = await Promise.all([
    loadEarn(),
    getShifts(1000),
    getEarningRows(),
    getHomeMoney(),
  ]);
  const sample = sampleEvenings(shifts, entries);
  const perEvening = sample.median == null ? null : sample.median * home.contributions.split;
  if (!perEvening || perEvening <= 0) return null;
  const hours = bestHours(earn.shifts, earn.dayEarnings, TZ);
  const evenings = Math.ceil(amount / perEvening);
  const candidates = [];
  for (let day = today(); day <= by; day = offsetDay(day, 1)) {
    const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
    const indexes = hours.cells[dow]
      .map((cell, index) => ({ ...cell, index }))
      .filter((cell) => cell.enough && cell.perHour != null);
    const best = indexes.sort((a, b) => (b.perHour ?? 0) - (a.perHour ?? 0))[0];
    if (best) candidates.push({ day, weekday: WEEKDAYS[dow], block: BLOCKS[best.index].label, shifts: best.shifts });
  }
  return {
    evenings,
    perEvening,
    fits: candidates.length >= evenings,
    dates: candidates.slice(0, Math.min(24, evenings)),
    available: candidates.length,
  };
}

export async function getHydroWhatIf(rate: number | null) {
  if (rate == null || !Number.isFinite(rate) || rate < 0 || rate > 5) return null;
  const current = await getChargingMonth();
  const past = current.months.filter((month) => month < current.month).slice(-12);
  const rows = await Promise.all(past.map((month) => getChargingMonth(month)));
  const done = rows.filter((row) => row.home.length || row.manual.length);
  const recent = done.slice(-3);
  const average = recent.length >= 3 ? recent.reduce((sum, month) => sum + month.homeKwh, 0) / recent.length : null;
  return {
    recent: recent.map((month) => ({ month: month.month, actual: month.bill, whatIf: month.homeKwh * rate })),
    forecast: Array.from({ length: 12 }, (_, i) => {
      const month = addMonths(`${current.month}-01`, i + 1).slice(0, 7);
      const prior = done.find((row) => row.month === addMonths(`${month}-01`, -12).slice(0, 7));
      const kwh = prior?.homeKwh ?? average;
      return {
        month,
        basis: prior ? "same month last year" : "last three recorded months",
        cost: kwh == null ? null : kwh * rate,
      };
    }),
  };
}

/** Highway signs (work order 8, item 58): the next dated things on the car's account, each with days to go. */
export type HighwaySign = { id: string; label: string; days: number; date: string };
export async function getHighwaySigns(): Promise<HighwaySign[]> {
  const page = await getMoneyPage();
  const now = new Date().toLocaleDateString("en-CA", { timeZone: "UTC" });
  const diff = (d: string) => Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${now}T12:00:00Z`)) / 86_400_000);
  const signs: HighwaySign[] = [];
  const add = (id: string, label: string, date: string | null | undefined) => {
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) signs.push({ id, label, days: diff(date), date });
  };
  add("loan", "Loan payment", page.planner.nextDate);
  add("insurance", "Insurance", page.costs.insuranceNext);
  const { renewalsDue } = await import("./money-extra");
  for (const r of await renewalsDue(90).catch(() => [])) add(`renewal-${r.label}`, r.label, r.due_on);
  const { getService, getOdometer } = await import("./home");
  const rows = await getService(await getOdometer().catch(() => null)).catch(() => []);
  for (const s of rows) {
    if (s.lastOn && s.everyMonths) {
      const d = new Date(`${s.lastOn}T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + s.everyMonths);
      add(`service-${s.id}`, s.label, d.toISOString().slice(0, 10));
    }
  }
  return signs
    .filter((s) => s.days >= -7 && s.days <= 120)
    .sort((a, b) => a.days - b.days)
    .slice(0, 5);
}
