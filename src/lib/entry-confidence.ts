export const ENTRY_LABEL = {
  earnings: "Uber",
  expenses: "Expense",
  homeEnergy: "Home charging",
  chargeCost: "Charging cost",
  placeRate: "Charging place rate",
  landlordRate: "Landlord rate",
};

export type EntryKind = keyof typeof ENTRY_LABEL;
export const isEntryKind = (value: unknown): value is EntryKind =>
  typeof value === "string" && Object.hasOwn(ENTRY_LABEL, value);

export const EXPENSE_LABELS: Record<string, string> = {
  tires: "Tires", washes: "Washes", parking: "Parking", repairs: "Repairs",
  insurance: "Insurance", other: "Other", winter_tires: "Winter tires",
  accessories: "Accessories", tint: "Window tint", maintenance: "Maintenance",
};

export type EntryView = {
  key: string;
  label: string;
  period: string;
  added: string | null;
  amount: number;
  tips: number;
  note: string | null;
};

export type EntryDay = { day: string; label: string; number: number; amount: number | null; estimated: boolean };
export type EntryHistory = { added: string | null; edits: number; changed: string | null; note: string | null };
export type EntryContextData = { recent: EntryView[]; days: EntryDay[]; history: EntryHistory | null };
export type EntryDraft = { kind: EntryKind; start: string; end: string; amount: number | null; key?: number };
export type EntryCheck = {
  duplicate: EntryView | null;
  overlap: { period: string; prior: number; total: number | null; estimated: boolean } | null;
  unusual: number | null;
  dateWarning: string | null;
};
export type EntryReceipt = {
  kind: EntryKind;
  entry: EntryView;
  week?: { earned: number; goal: number | null };
  undoId: string | null;
};
export type EntryState = {
  ok: boolean;
  message: string;
  confirmation?: EntryView;
  receipt?: EntryReceipt;
} | null;

export function entryAmount(kind: EntryKind, value: number, hidden = false) {
  if (kind === "homeEnergy") return `${value.toLocaleString("en-CA", { maximumFractionDigits: 2 })} kWh`;
  const rate = kind === "placeRate" || kind === "landlordRate";
  if (hidden) return rate ? "$•••/kWh" : "$•••";
  const digits = rate ? 4 : 2;
  return `$${value.toLocaleString("en-CA", { minimumFractionDigits: digits, maximumFractionDigits: digits })}${rate ? "/kWh" : ""}`;
}

export function isEntryDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000")) return false;
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}
