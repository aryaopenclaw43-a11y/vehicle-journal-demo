import { entryAmount, type EntryKind, type EntryView } from "./entry-confidence";

export type LedgerKind = EntryKind | "tips";
export type LedgerRow = Omit<EntryView, "tips"> & {
  kind: LedgerKind;
  start: string | null;
  end: string | null;
  addedDay: string | null;
  addedOrder: number;
  markers: string[];
  category: string | null;
  duplicates: { id: string; other: string; period: string }[];
  monthly?: Record<string, number>;
};
export type LedgerGap = { day: string; label: string; count: number };
export type LedgerWeek = { key: string; label: string };

export function ledgerAmount(kind: LedgerKind, value: number, hidden: boolean) {
  return entryAmount(kind === "tips" ? "earnings" : kind, value, hidden);
}

export function ledgerWeek(day: string | null) {
  if (!day) return "";
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}
