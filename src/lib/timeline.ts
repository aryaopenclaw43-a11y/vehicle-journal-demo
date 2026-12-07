export type TimelineKind = "drive" | "charge" | "parked" | "asleep" | "gap";
export type Totals = { km: number; kwh: number; cost: number; uber: number };
export const emptyTotals = (): Totals => ({ km: 0, kwh: 0, cost: 0, uber: 0 });
export type TimelineSegment = Totals & {
  kind: TimelineKind;
  start: number;
  end: number;
  place: string | null;
  startBattery: number | null;
  endBattery: number | null;
  driveId?: number;
  chargeId?: number;
  tag?: string | null;
  power?: number | null;
  speed?: number | null;
  totals: Totals;
};
export type Timeline = { day: string; length: number; now: number; segments: TimelineSegment[]; totals: Totals };
export type TimelineDay = { day: string; km: number; active: boolean };
export const kinds: Record<TimelineKind, { label: string; color: string }> = {
  drive: { label: "Driving", color: "#63bad7" },
  charge: { label: "Charging", color: "#77ba89" },
  parked: { label: "Parked", color: "#d6ac77" },
  asleep: { label: "Asleep", color: "#a490c4" },
  gap: { label: "No data", color: "#646974" },
};
export function validDay(day: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T12:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === day;
}
export function offsetDay(day: string, days: number) {
  return new Date(Date.parse(day + "T12:00:00Z") + days * 86400000).toISOString().slice(0, 10);
}
