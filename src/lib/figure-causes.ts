/**
 * Which recorded events can explain a move in a figure (Work Order 8, A1 item 2).
 * These are events that happened since the previous reading, not an exact split of the change, so the page words them as possible causes.
 */
export type EventKind = "drives" | "charges" | "earnings" | "expenses" | "settings";

const DRIVE = ["battery.level", "battery.range", "car.odometer", "day.distance", "month.km", "month.uberKm"];
const CHARGE = ["day.energy", "charging.bill", "charging.homeKwh", "month.landlordBill", "month.landlordKwh", "battery.health"];
const MONEY = ["money.paidPct", "money.covers", "money.jar", "money.paidOff", "money.earnedBack", "money.loanBalance", "money.projected", "money.realCost", "money.costPerKm", "month.uber", "month.gasSaved", "earnings.week", "day.earned"];

export function eventKinds(figureId: string): EventKind[] {
  if (figureId === "battery.level" || figureId === "battery.range") return ["drives", "charges"];
  if (DRIVE.includes(figureId)) return ["drives"];
  if (CHARGE.includes(figureId)) return ["charges"];
  if (figureId === "month.gasSaved") return ["drives", "charges", "settings"];
  if (figureId === "day.earned" || figureId === "month.uber" || figureId === "earnings.week") return ["earnings"];
  if (MONEY.includes(figureId)) return ["earnings", "expenses", "settings"];
  return [];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (n: number, digits = 1) => n.toLocaleString("en-CA", { maximumFractionDigits: digits });
const cad = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type EventCounts = {
  drives: { n: number; km: number };
  charges: { n: number; kwh: number };
  earnings: { n: number; amount: number };
  expenses: { n: number; amount: number };
  settings: string[];
};

/** Plain sentences for each kind with something in it; empty when nothing was recorded. */
export function describeCauses(kinds: EventKind[], c: EventCounts): string[] {
  const out: string[] = [];
  for (const kind of kinds) {
    if (kind === "drives" && c.drives.n > 0) out.push(`${plural(c.drives.n, "drive")} recorded (${num(c.drives.km)} km)`);
    if (kind === "charges" && c.charges.n > 0) out.push(`${plural(c.charges.n, "charge")} recorded (${num(c.charges.kwh)} kWh)`);
    if (kind === "earnings" && c.earnings.n > 0) out.push(`${plural(c.earnings.n, "earnings entry", "earnings entries")} added (${cad(c.earnings.amount)})`);
    if (kind === "expenses" && c.expenses.n > 0) out.push(`${plural(c.expenses.n, "expense")} added (${cad(c.expenses.amount)})`);
    if (kind === "settings" && c.settings.length > 0) {
      const shown = c.settings.slice(0, 3).join(", ");
      const more = c.settings.length > 3 ? ` and ${c.settings.length - 3} more` : "";
      out.push(`${c.settings.length === 1 ? "a setting" : `${c.settings.length} settings`} changed: ${shown}${more}`);
    }
  }
  return out;
}

/** Setting groups (from the settings schema) whose values feed each family of figures; other settings are never named as a cause. */
export function settingGroupsFor(figureId: string): string[] {
  if (figureId === "month.gasSaved") return ["compare"];
  if (figureId === "battery.health") return ["battery"];
  return ["goal", "planner", "fsd", "compare"];
}
