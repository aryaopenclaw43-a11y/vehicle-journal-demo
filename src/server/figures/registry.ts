import "server-only";

import { cache } from "react";
import { num } from "@/lib/car";
import { read } from "../db";
import { getBattery } from "../battery";
import { getChargingMonth } from "../charging";
import { getToday } from "../home";
import { today, TZ } from "../journal-data";
import { carId, snapshot } from "../live";
import { getMoneyPage, type HomeMoney } from "../money";
import { getEarningRows, weeklyEarnings } from "../uber";

import { type FigureValue, storedValue } from "./store";

export type { FigureValue } from "./store";
type Kind = "measured" | "entered" | "derived" | "estimate";
type Group = "board" | "money" | "charging" | "battery";
type Explanation = { simple: string; formula: string; inputs: { label: string; value: FigureValue }[] };
type Source = {
  position: Awaited<ReturnType<typeof savedPosition>> | null;
  day: Awaited<ReturnType<typeof getToday>>;
  money: Awaited<ReturnType<typeof getMoneyPage>>;
  charge: Awaited<ReturnType<typeof getChargingMonth>>;
  battery: Awaited<ReturnType<typeof getBattery>>;
  week: number;
};
type Key = keyof Source;
type LoadSource = <K extends Key>(key: K) => Promise<Source[K]>;
type Figure = {
  id: string; label: string; unit: string; page: Group; kind: Kind;
  compute: (day?: string) => Promise<FigureValue>;
  current: (load: LoadSource) => Promise<FigureValue>;
  explain: () => Promise<Explanation>;
};

const settlement = (d: string) => d === today() ? undefined : d;

export const savedPosition = cache(async (day?: string) => {
  const [row] = await read<{ battery_level: number | null; rated_battery_range_km: number | null; odometer: number | null; date: Date }>(
    `select battery_level, rated_battery_range_km, odometer, date from positions where car_id = $1
       and ($2::date is null or date < (($2::date + 1)::timestamp at time zone $3) at time zone 'UTC')
       order by date desc limit 1`, [carId, day ?? null, TZ],
  );
  return row ?? null;
});

const readers: { [K in Key]: () => Promise<Source[K]> } = {
  position: cache(async () => {
    const stored = await savedPosition();
    const live = snapshot().values;
    const value = (key: string) => num(live[key]?.value);
    const battery_level = value("battery_level") ?? stored?.battery_level ?? null;
    const rated_battery_range_km = value("rated_battery_range_km") ?? stored?.rated_battery_range_km ?? null;
    const odometer = value("odometer") ?? stored?.odometer ?? null;
    if (battery_level == null && rated_battery_range_km == null && odometer == null) return null;
    return { battery_level, rated_battery_range_km, odometer, date: stored?.date ?? new Date() };
  }),
  day: cache(() => getToday()),
  money: cache(() => getMoneyPage()),
  charge: cache(() => getChargingMonth()),
  battery: cache(() => getBattery()),
  week: cache(async () => weeklyEarnings(await getEarningRows())),
};

type Definition<K extends Key> = {
  id: string; label: string; unit: string; page: Group; kind: Kind; source: K;
  value: (source: Source[K]) => FigureValue;
  simple: string; formula: string;
  inputs?: (source: Source[K]) => Explanation["inputs"];
  historical?: (day: string) => Promise<FigureValue>;
};

function define<K extends Key>(d: Definition<K>): Figure {
  return {
    id: d.id, label: d.label, unit: d.unit, page: d.page, kind: d.kind,
    current: async (load) => d.value(await load(d.source)),
    compute: async (day = today()) => {
      const past = settlement(day);
      if (!past) return d.value(await readers[d.source]());
      const stored = await storedValue(d.id, past);
      return stored ?? await d.historical?.(past) ?? null;
    },
    explain: async () => ({
      simple: d.simple, formula: d.formula,
      inputs: d.inputs ? d.inputs(await readers[d.source]()) : [],
    }),
  };
}

export function boardMoneyValues(m: HomeMoney) {
  const { goal: g, month: t } = m;
  const covers = g.loan.payment > 0 ? g.paceMonthly / g.loan.payment : 0;
  return {
    "money.paidPct": Math.min(100, g.pct * 100),
    "money.covers": Math.round(covers * 100),
    "money.jar": m.jar.balance,
    "money.paidOff": g.paidOff,
    "money.earnedBack": g.earnedBack,
    "money.loanBalance": g.loan.balance,
    "money.projected": g.projected,
    "money.realCost": g.outOfPocket,
    "month.km": t.km,
    "month.uberKm": t.uberKm,
    "month.landlordBill": t.landlordBill,
    "month.landlordKwh": t.landlordKwh,
    "month.gasSaved": t.gasSaved,
    "month.uber": g.uberThisMonth,
  };
}

function financial(
  id: keyof ReturnType<typeof boardMoneyValues>, label: string, unit: string, simple: string, formula: string,
  options: { page?: Group; kind?: Kind; inputs?: Definition<"money">["inputs"] } = {},
) {
  return define({ id, label, unit, simple, formula, source: "money", page: options.page ?? "board", kind: options.kind ?? "derived",
    value: (m) => boardMoneyValues(m.home)[id], inputs: options.inputs });
}

function position(id: string, label: string, unit: string, key: "battery_level" | "rated_battery_range_km" | "odometer", simple: string) {
  const value = (p: Source["position"]) => p?.[key] ?? null;
  return define({ id, label, unit, simple, source: "position", kind: key === "rated_battery_range_km" ? "estimate" : "measured",
    page: "board", formula: "Live TeslaMate reading when available, otherwise the latest saved position.", value, historical: async (d) => value(await savedPosition(d)) });
}

function daily(id: string, label: string, unit: string, key: "km" | "kwh" | "earned", simple: string, formula: string) {
  return define({ id, label, unit, simple, source: "day", kind: "derived", page: "board", formula, value: (s) => s[key],
    historical: key === "earned" ? undefined : async (d) => (await recordedDay(d))?.[key] ?? null });
}

const recordedDay = cache((day: string) => getToday(day));
const inputs = (...pairs: [string, FigureValue][]) => pairs.map(([label, value]) => ({ label, value }));

export const figures: readonly Figure[] = [
  position("battery.level", "Battery charge", "%", "battery_level", "The charge level last reported by the car."),
  position("battery.range", "Rated range", "km", "rated_battery_range_km", "The car’s estimate of range at that charge level."),
  position("car.odometer", "Odometer", "km", "odometer", "Total distance on the car’s odometer."),
  daily("day.distance", "Distance today", "km", "km", "Distance from drives that started today.", "Sum of each drive’s nonnegative end minus start odometer distance."),
  daily("day.energy", "Charging energy today", "kWh", "kwh", "Energy taken from chargers today.", "Sum of wall energy for charges started on the day, or energy added where wall energy is absent."),
  daily("day.earned", "Earnings today", "CAD", "earned", "The day’s share of entered earnings.", "Divide each entered amount equally over its covered days and sum the shares."),
  financial("money.paidPct", "Paid off", "%", "The share of the full car cost you’ve paid.", "Paid amount ÷ full cost with loan interest, capped at 100% on the Board.",
    { inputs: ({ home }) => inputs(["Paid amount", home.goal.paidOff], ["Full cost", home.goal.total]) }),
  financial("money.covers", "Payment covered", "%", "What the car earns back compared with a monthly payment.", "Monthly earned-back pace ÷ monthly payment, rounded to a whole percent.",
    { kind: "estimate", inputs: ({ home }) => inputs(["Monthly pace", home.goal.paceMonthly], ["Monthly payment", home.goal.loan.payment]) }),
  financial("money.jar", "Jar balance", "CAD", "Uber money set aside, after expenses.", "Uber earnings × jar share − entered expenses.",
    { inputs: ({ home }) => inputs(["Uber", home.contributions.uber], ["Jar share", 1 - home.contributions.split], ["Expenses", home.jar.expensesTotal]) }),
  financial("money.paidOff", "Amount paid", "CAD", "The down payment plus payments to the lender.", "Down payment + scheduled payments due through today.",
    { inputs: ({ home }) => inputs(["Down payment", home.goal.loan.down], ["Payments", home.goal.loan.paidSoFar]) }),
  financial("money.earnedBack", "Earned back to date", "CAD", "Uber’s payoff share plus estimated savings on gas.", "Uber earnings × payoff share + estimated gas saved.",
    { page: "money", kind: "estimate", inputs: ({ home }) => inputs(["Uber", home.contributions.uber], ["Payoff share", home.contributions.split], ["Gas saved", home.contributions.gasSaved]) }),
  financial("money.loanBalance", "Loan balance", "CAD", "Principal still outstanding on the scheduled loan.", "Remaining principal from the existing loan schedule.", { page: "money", kind: "estimate" }),
  financial("money.projected", "Scheduled payoff date", "", "The final payment date on the loan schedule.", "Loan schedule using principal, interest rate, instalment and first payment.", { page: "money", kind: "estimate" }),
  financial("money.realCost", "Paid after earned back", "CAD", "What you have paid after the car’s earned-back total.", "Paid amount − earned back.", { page: "money", kind: "estimate" }),
  financial("month.km", "Distance this month", "km", "Recorded drives plus distance identified in odometer gaps.", "Recorded distance + allocated odometer gap distance.", { kind: "estimate" }),
  financial("month.uberKm", "Uber distance this month", "km", "Distance from drives tagged Uber.", "Sum of recorded distance for Uber-tagged drives."),
  financial("month.landlordBill", "Landlord bill on Board", "CAD", "Home charging at the rates in effect.", "Sum of home charging kWh × the applicable landlord rate, including entered home energy.",
    { inputs: ({ home }) => inputs(["Home charging (kWh)", home.month.landlordKwh], ["Current landlord rate", home.inputs.landlord]) }),
  financial("month.landlordKwh", "Home charging this month", "kWh", "Recorded and entered home charging energy.", "Recorded home charging + entered home energy."),
  financial("month.gasSaved", "Gas saved this month", "CAD", "Estimated gas cost avoided, less estimated electricity cost.", "Sum of daily comparison-car gas cost − estimated daily electricity cost.",
    { kind: "estimate", inputs: ({ home }) => inputs(["Comparison car", home.basis.carName], ["Fuel consumption (L/100 km)", home.basis.l100], ["Electricity per km", home.basis.elecPerKm], ["Distance (km)", home.month.km]) }),
  financial("month.uber", "Uber earnings this month", "CAD", "Entered earnings allocated to the month.", "Sum of each entry’s share for days in the month."),
  define({ id: "money.costPerKm", label: "Money page cost per kilometre", unit: "CAD/km", page: "money", kind: "estimate", source: "money",
    simple: "Allocated car cost divided by distance.", formula: "Existing allocated cost total ÷ kilometres.", value: (p) => p.costs.km > 0 ? p.costs.spreadTotal / p.costs.km : null,
    inputs: (p) => inputs(["Allocated total", p.costs.spreadTotal], ["Distance (km)", p.costs.km]) }),
  define({ id: "charging.bill", label: "Landlord bill on Charging", unit: "CAD", page: "charging", kind: "derived", source: "charge",
    simple: "The monthly home charging bill.", formula: "Sum of home energy at its applicable landlord rate.", value: (x) => x.bill, inputs: (x) => inputs(["Home energy (kWh)", x.homeKwh]) }),
  define({ id: "charging.homeKwh", label: "Home energy on Charging", unit: "kWh", page: "charging", kind: "derived", source: "charge",
    simple: "Home charging energy for the month.", formula: "Recorded home session energy plus manually entered home energy.", value: (x) => x.homeKwh }),
  define({ id: "battery.health", label: "Battery health", unit: "%", page: "battery", kind: "estimate", source: "battery",
    simple: "The battery’s estimated capacity compared with when it was new.", formula: "Average of the last three qualifying range readings scaled to full charge, divided by the new range.",
    value: (b) => b.health, inputs: (b) => inputs(["Baseline range (km)", b.baseline], ["Latest full-charge equivalent (km)", b.latest?.km ?? null]) }),
  define({ id: "earnings.week", label: "Uber earnings this week", unit: "CAD", page: "money", kind: "derived", source: "week",
    simple: "Entered Uber earnings and tips allocated to this week.", formula: "Sum of daily shares of earnings and tips from Monday to today.", value: (n) => n }),
];

export const figureById = (id: string) => figures.find((f) => f.id === id);

export async function currentFigures(selected: readonly Figure[] = figures) {
  const pending = new Map<Key, Promise<Source[Key]>>();
  const load: LoadSource = <K extends Key>(key: K) => {
    const source = pending.get(key) as Promise<Source[K]> | undefined;
    if (source !== undefined) return source;
    const next = readers[key]();
    pending.set(key, next);
    return next;
  };
  return Promise.all(selected.map(async (figure) => ({
    id: figure.id,
    value: await figure.current(load).catch((error) => {
      console.error(`[figure ${figure.id}]`, (error as Error).message);
      return null;
    }),
  })));
}

export async function reconstructedFigures(day: string) {
  const [position, totals] = await Promise.all([savedPosition(day), recordedDay(day)]);
  return {
    "battery.level": position?.battery_level ?? null,
    "battery.range": position?.rated_battery_range_km ?? null,
    "car.odometer": position?.odometer ?? null,
    "day.distance": position ? totals.km : null,
    "day.energy": position ? totals.kwh : null,
  };
}
