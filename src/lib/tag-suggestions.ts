/**
 * It learns your tags (Work Order 8, B2 item 29): for a drive with no tag, suggest the tag the owner gave to similar drives, with the reason.
 * Only tags the owner chose by hand are learned from. Nothing is ever tagged by itself, and tag rules are untouched.
 */
export type Tag = "uber" | "family" | "personal";
export const TAG_LABEL: Record<Tag, string> = { uber: "Uber", family: "family", personal: "personal" };

export type DriveFeatures = {
  id: number;
  tag: Tag | null;
  source: "manual" | "auto" | null;
  startCell: string | null;
  endCell: string | null;
  weekend: boolean;
  /** Minutes after local midnight when the drive started. */
  minutes: number;
};

export type Suggestion = { driveId: number; tag: Tag; count: number; total: number; basis: "route" | "destination"; sameTime: boolean; reason: string };

export const MIN_EXAMPLES = 3;
export const MIN_SHARE = 0.75;
export const TIME_WINDOW_MINUTES = 90;

const sameTimeOfDay = (a: DriveFeatures, b: DriveFeatures) => a.weekend === b.weekend && Math.abs(a.minutes - b.minutes) <= TIME_WINDOW_MINUTES;

/** The winning tag among examples when enough of them agree, else null. */
function verdict(examples: DriveFeatures[]): { tag: Tag; count: number; total: number } | null {
  if (examples.length < MIN_EXAMPLES) return null;
  const counts = new Map<Tag, number>();
  for (const e of examples) if (e.tag) counts.set(e.tag, (counts.get(e.tag) ?? 0) + 1);
  const [top, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
  return top && count && count >= MIN_EXAMPLES && count / examples.length >= MIN_SHARE ? { tag: top, count, total: examples.length } : null;
}

/** A suggestion for one untagged drive, or null when the owner's own tagging does not point clearly one way. */
export function suggestFor(target: DriveFeatures, drives: readonly DriveFeatures[]): Suggestion | null {
  if (target.tag) return null;
  const learned = drives.filter((d) => d.id !== target.id && d.tag && d.source === "manual");
  const make = (v: { tag: Tag; count: number; total: number }, basis: Suggestion["basis"], sameTime: boolean): Suggestion => ({
    driveId: target.id, ...v, basis, sameTime,
    reason: `Like your ${v.count} ${TAG_LABEL[v.tag]} drives: ${basis === "route" ? "same start and end" : "same destination"}${sameTime ? ", same time of day" : ""}`,
  });
  if (target.startCell && target.endCell) {
    const route = learned.filter((d) => d.startCell === target.startCell && d.endCell === target.endCell);
    const timed = verdict(route.filter((d) => sameTimeOfDay(d, target)));
    if (timed) return make(timed, "route", true);
    const any = verdict(route);
    if (any) return make(any, "route", false);
  }
  if (target.endCell) {
    const destination = verdict(learned.filter((d) => d.endCell === target.endCell && sameTimeOfDay(d, target)));
    if (destination) return make(destination, "destination", true);
  }
  return null;
}

/** Suggestions for the most recent untagged drives (newest first in `drives`), at most `limit`. */
export function suggestAll(drives: readonly DriveFeatures[], limit = 5): Suggestion[] {
  const out: Suggestion[] = [];
  for (const d of drives) {
    if (out.length >= limit) break;
    const s = suggestFor(d, drives);
    if (s) out.push(s);
  }
  return out;
}
