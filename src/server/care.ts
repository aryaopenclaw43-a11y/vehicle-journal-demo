import "server-only";

import { CARE_KINDS, type CareKind, checklistFor } from "@/lib/care";

import { getAllDrives, localDay } from "./drive-data";
import { read } from "./db";
import { getCharges, getSettings, sBool, today } from "./journal-data";

export type CareRow = { id: number; kind: CareKind; done_on: string; cost: number | null; note: string | null; expense_id: number | null };

export async function getCareLog(): Promise<CareRow[]> {
  return read<CareRow>("select id, kind, done_on::text, cost::float as cost, note, expense_id from journal.care_log where deleted_at is null order by done_on desc, id desc limit 200");
}

/** Days since the last wash, and how many days since then the car was driven (salted roads from November to April). */
export async function washState() {
  const [last] = await read<{ done_on: string }>("select done_on::text from journal.care_log where kind = 'wash' and deleted_at is null order by done_on desc limit 1");
  const since = last?.done_on ?? null;
  const drives = await getAllDrives().catch(() => []);
  const days = new Set(drives.filter((d) => (since == null || localDay(d.start) > since) && d.km >= 0.5).map((d) => localDay(d.start)));
  const now = today();
  return { last: since, daysSince: since ? Math.round((Date.parse(`${now}T12:00:00Z`) - Date.parse(`${since}T12:00:00Z`)) / 86_400_000) : null, drivingDays: days.size };
}

/** A reminder from November to April after 21 days of driving since the last wash (or ever, if none is logged). */
export async function washReminder() {
  const settings = await getSettings();
  if (!sBool(settings, "alert_wash", true)) return null;
  const m = Number(today().slice(5, 7));
  if (!(m >= 11 || m <= 4)) return null;
  const w = await washState();
  if (w.drivingDays < 21) return null;
  return w;
}

export type ChecklistState = { season: string; kind: "winter" | "spring"; items: { id: string; label: string; href?: string; done: boolean }[]; dismissed: boolean };

export async function getChecklist(): Promise<ChecklistState | null> {
  const c = checklistFor(today());
  if (!c) return null;
  const s = await getSettings();
  const saved = s[`checklist_${c.season}`] as { done?: string[]; dismissed?: boolean } | undefined;
  const done = new Set(saved?.done ?? []);
  const items = c.items.map((i) => ({ ...i, done: done.has(i.id) }));
  if (saved?.dismissed || items.every((i) => i.done)) return null;
  return { season: c.season, kind: c.kind, items, dismissed: false };
}

export const careLabel = (k: string) => CARE_KINDS.find((x) => x.value === k)?.label ?? k;

/** Charging records, for the habits' energy-share figure (last 90 days). */
export async function fastShare90() {
  const cutoff = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
  const cs = (await getCharges()).filter((c) => c.day >= cutoff);
  const total = cs.reduce((s, c) => s + c.added, 0);
  if (cs.length < 3 || total <= 0) return { share: null as number | null, sessions: cs.length };
  return { share: (cs.filter((c) => c.kind === "DC fast").reduce((s, c) => s + c.added, 0) / total) * 100, sessions: cs.length };
}

/** Share of parked time above 90% and below 10%, from the Journal's own 15-minute snapshots (last 90 days). Needs 14 days of them. */
export async function parkedShares() {
  const [r] = await read<{ n: number; days: number; hi: number; lo: number }>(
    `select count(*)::int as n,
            count(distinct (at at time zone 'utc')::date)::int as days,
            count(*) filter (where battery_level >= 90)::int as hi,
            count(*) filter (where battery_level < 10)::int as lo
       from journal.vehicle_snapshots
      where at > now() - interval '90 days' and battery_level is not null
        and coalesce(state, '') not in ('driving', 'charging') and coalesce(charging_state, '') not in ('Charging', 'Starting')`,
  );
  if (!r || r.days < 14 || r.n < 200) return { above90: null as number | null, below10: null as number | null, days: r?.days ?? 0, snapshots: r?.n ?? 0 };
  return { above90: (r.hi / r.n) * 100, below10: (r.lo / r.n) * 100, days: r.days, snapshots: r.n };
}
