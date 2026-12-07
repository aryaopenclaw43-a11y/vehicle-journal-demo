import "server-only";

import { read, write } from "./db";
import { getDrives, type DriveItem } from "./drives";
import { TZ, today } from "./journal-data";
import { autoEndShift, tagShiftDrives } from "./uber";

export type Rule = { id: number; name: string; place: string; from_time: string; to_time: string; days: number[]; tag: "uber" | "family" | "personal"; enabled: boolean };

export async function listRules(): Promise<Rule[]> {
  return read<Rule>("select id, name, place, from_time, to_time, days, tag, enabled from journal.tag_rules order by id");
}

function localMinutes(d: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "0";
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { dow, mins: (Number(get("hour")) % 24) * 60 + Number(get("minute")) };
}
const toMins = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** "Drives that start at [place] between [times] on [days]." The window may run past midnight. */
export function ruleMatches(r: Pick<Rule, "place" | "from_time" | "to_time" | "days">, d: DriveItem) {
  if (!d.from || !d.from.toLowerCase().includes(r.place.trim().toLowerCase())) return false;
  const { dow, mins } = localMinutes(d.start);
  if (!r.days.includes(dow)) return false;
  const a = toMins(r.from_time);
  const b = toMins(r.to_time);
  return a <= b ? mins >= a && mins <= b : mins >= a || mins <= b;
}

/** Which past drives a rule would match, and how many of them already have a tag (those are never changed). */
export async function previewRule(r: Pick<Rule, "place" | "from_time" | "to_time" | "days">) {
  const { drives } = await getDrives("2000-01-01", today());
  const hits = drives.filter((d) => ruleMatches(r, d));
  return { count: hits.length, tagged: hits.filter((d) => d.tag != null).length, sample: hits.slice(0, 5) };
}

/**
 * Tags every untagged drive that matches an enabled rule, as an automatic tag. A tag the owner set by hand is never
 * overwritten, and neither is one a rule or the school-run rule already set. Safe to run again and again.
 */
export async function applyTagRules(): Promise<number> {
  // Shifts (item 44): end a forgotten one, then tag the drives inside shifts as Uber.
  await autoEndShift().catch((e) => console.error("[shift auto end]", (e as Error).message));
  await tagShiftDrives().catch((e) => console.error("[shift tag]", (e as Error).message));
  const rules = (await listRules()).filter((r) => r.enabled);
  if (!rules.length) return 0;
  const { drives } = await getDrives("2000-01-01", today());
  const taken = new Set(drives.filter((d) => d.tag != null).map((d) => d.id));
  let n = 0;
  for (const r of rules) {
    const ids = drives.filter((d) => !taken.has(d.id) && ruleMatches(r, d)).map((d) => d.id);
    if (!ids.length) continue;
    await write(
      `insert into journal.drive_tags (drive_id, tag, source)
       select unnest($1::int[]), $2, 'auto' on conflict (drive_id) do nothing`,
      [ids, r.tag],
    );
    for (const id of ids) taken.add(id);
    n += ids.length;
  }
  return n;
}
