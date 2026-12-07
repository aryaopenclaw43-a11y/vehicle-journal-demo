// The Garage that grows (work orders 7 Q1 and 9 E1). The room improves as the car is paid off: each stage is a set of named nodes in the 3D garage that appear at a
// paid-off percentage. Nothing is invented: the percentage is the existing "paid off" figure from the Money page, and with it missing or the switch set to
// "Always show the full garage" every stage is shown. Objects that are not built yet are still reachable from the list; only the decoration waits.

export type Stage = { at: number; id: string; label: string; line: string; nodes: string[]; polish?: boolean; light?: boolean };

export const STAGES: Stage[] = [
  { at: 10, id: "bench", label: "The workbench and tool chest", line: "The workbench, the tool chest, the leather box and the tire rack arrive.", nodes: ["decor_bench", "obj_tools", "obj_documents", "obj_tires"] },
  { at: 25, id: "shelf", label: "The trophy shelf", line: "The trophy shelf goes up, with its picture light.", nodes: ["obj_medals"] },
  { at: 40, id: "wall", label: "The wall gauges and the calendar", line: "The brass gauges are mounted and the calendar is hung.", nodes: ["obj_gauges", "obj_calendar"] },
  { at: 50, id: "floor", label: "The polished floor", line: "The floor is polished, and the car reflects in it.", nodes: [], polish: true },
  { at: 65, id: "map", label: "The map table", line: "The map table arrives in the corner.", nodes: ["obj_map"] },
  { at: 80, id: "light", label: "Warm light and the framed photograph", line: "The warm ceiling light comes up and the framed photograph is hung.", nodes: ["obj_photo"], light: true },
  { at: 100, id: "plaque", label: "The brass plaque", line: "The full showroom, with a small brass plaque carrying the payoff date.", nodes: ["obj_plaque"] },
];

export type Growth = {
  full: boolean;
  pct: number | null;
  earned: Stage[];
  next: Stage | null;
  hidden: string[];
  ghost: string[];
  polished: boolean;
  bright: boolean;
};

/** What the room shows for a paid-off percentage. `full` (or no figure) shows everything. */
export function growth(pct: number | null, full: boolean): Growth {
  if (full || pct == null) return { full: true, pct, earned: STAGES, next: null, hidden: [], ghost: [], polished: true, bright: true };
  const earned = STAGES.filter((s) => pct >= s.at);
  const later = STAGES.filter((s) => pct < s.at);
  const next = later[0] ?? null;
  return {
    full: false,
    pct,
    earned,
    next,
    hidden: later.flatMap((s) => s.nodes),
    ghost: next ? next.nodes : [],
    polished: earned.some((s) => s.polish),
    bright: earned.some((s) => s.light),
  };
}

/** About how many weeks to the next stage at the pace so far (percent paid per month since the start). Null when there is no pace to speak of. */
export function weeksToNext(pct: number | null, monthsElapsed: number | null, next: Stage | null): number | null {
  if (pct == null || monthsElapsed == null || next == null || pct <= 0 || monthsElapsed <= 0) return null;
  const perMonth = pct / monthsElapsed;
  return Math.max(1, Math.round(((next.at - pct) / perMonth) * 4.345));
}
