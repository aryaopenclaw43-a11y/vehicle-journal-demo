import "server-only";

import { type Effect, inverse, proportional } from "@/lib/assumption-effect";

import { getBattery } from "../battery";
import { getSettings, sNum, sStr, today } from "../journal-data";
import { getMoneyPage, getMoneyPeriod } from "../money";

export type Assumption = {
  id: string;
  label: string;
  value: string;
  origin: "set by you" | "starting value" | "price list" | "feed";
  href: string;
  where: string;
  figures: string[];
  /** Null means the effect has not been worked out; the page says so instead of guessing. */
  effects: Effect[] | null;
};

const list = (e: Effect | null): Effect[] => (e ? [e] : []);

/** Every assumption the dashboard makes, with its value, where to change it, the figures it touches and a 10% sensitivity worked out from the live figures. */
export async function getAssumptions(): Promise<Assumption[]> {
  const settings = await getSettings();
  const [page, battery] = await Promise.all([getMoneyPage(), getBattery().catch(() => null)]);
  const home = page.home;
  const now = today();
  const month = await getMoneyPeriod(`${now.slice(0, 7)}-01`, now).catch(() => null);
  const origin = (key: string): Assumption["origin"] => (settings[key] === undefined || settings[key] === null ? "starting value" : "set by you");
  const share = home.contributions.split;
  const uber = home.contributions.uber;
  const shareEffect = (figureId: string, label: string, sign: 1 | -1): Effect => ({
    figureId, label, unit: "CAD", low: -uber * share * 0.1 * sign, high: uber * share * 0.1 * sign,
  });
  const baseline = sNum(settings, "battery_baseline_km");
  const gasEffects = month ? list(proportional(month.gas, "month.gasSaved", "Gas saved this month", "CAD")) : [];

  return [
    {
      id: "gas-l100", label: "Comparison car fuel use", value: `${home.basis.l100} L/100 km (${home.basis.carName})`,
      origin: origin(home.basis.compare === "rav4" ? "compare_rav4_l100" : "compare_civic_l100"),
      href: "/settings/compare", where: "Settings → Gas car to compare with", figures: ["month.gasSaved", "money.earnedBack"], effects: gasEffects,
    },
    {
      id: "gas-price", label: "Gas price", value: `${home.basis.gasPrice == null ? "no price" : `$${home.basis.gasPrice.toFixed(3)}/L`}${home.basis.gasNote ? `, ${home.basis.gasNote}` : ""}`,
      origin: home.basis.gasNote?.toLowerCase().includes("placeholder") ? "starting value" : "feed", href: "/settings/prices", where: "Settings → Prices", figures: ["month.gasSaved", "money.earnedBack"], effects: gasEffects,
    },
    {
      id: "landlord-rate", label: "Home electricity price", value: home.inputs.landlord == null ? "no price" : `$${home.inputs.landlord.toFixed(4)}/kWh`,
      origin: "price list", href: "/settings/prices", where: "Settings → Prices", figures: ["month.landlordBill", "charging.bill"],
      effects: list(proportional(home.month.landlordBill, "month.landlordBill", "Landlord bill on Board", "CAD")),
    },
    {
      id: "uber-share", label: "Share of Uber counted as earned back", value: `${Math.round(share * 100)}%`, origin: origin("split_payoff_pct"),
      href: "/settings/money", where: "Settings → Car, loan and goal", figures: ["money.earnedBack", "money.jar", "money.paidPct", "money.covers"],
      effects: [shareEffect("money.earnedBack", "Earned back to date", 1), shareEffect("money.jar", "Jar balance", -1)],
    },
    {
      id: "battery-baseline", label: "Range at 100% when new", value: baseline ? `${baseline} km` : "not set", origin: origin("battery_baseline_km"),
      href: "/settings/battery", where: "Settings → Battery and warranty", figures: ["battery.health"],
      effects: battery?.health != null ? list(inverse(battery.health, "battery.health", "Battery health", "%")) : [],
    },
    {
      id: "loan-rate", label: "Loan interest", value: `${sNum(settings, "loan_rate_pct", 0)}% a year`, origin: origin("loan_rate_pct"),
      href: "/settings/money", where: "Settings → Car, loan and goal", figures: ["money.paidPct", "money.loanBalance", "money.projected"], effects: null,
    },
    {
      id: "insurance-date", label: "First insurance payment date", value: sStr(settings, "insurance_first_payment", "2030-01-15"), origin: origin("insurance_first_payment"),
      href: "/settings/money", where: "Settings → Car, loan and goal", figures: ["money.costPerKm", "money.realCost"], effects: null,
    },
    {
      id: "wall-kwh", label: "Energy use when a month has too little data", value: `${sNum(settings, "wall_kwh_per_100km", 18.3)} kWh/100 km`, origin: origin("wall_kwh_per_100km"),
      href: "/settings/car", where: "Settings → Car and alerts", figures: ["month.gasSaved"], effects: null,
    },
    {
      id: "wear", label: "Wear allowance per km", value: `${sNum(settings, "wear_cents_per_km", 6)}¢`, origin: origin("wear_cents_per_km"),
      href: "/settings/trips", where: "Settings → Trips", figures: [], effects: null,
    },
    {
      id: "warming-kw", label: "Power used while warming the car", value: `${sNum(settings, "warming_kw", 3)} kW`, origin: origin("warming_kw"),
      href: "/settings/car", where: "Settings → Car and alerts", figures: [], effects: null,
    },
  ];
}
