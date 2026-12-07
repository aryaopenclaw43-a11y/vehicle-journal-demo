import "server-only";

import { createHash } from "node:crypto";

import { getAllDrives, localParts } from "./drive-data";
import { read, write } from "./db";
import { getSettings, sNum, TZ, today } from "./journal-data";
import { getHomeMoney } from "./money";

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000) + 1;
const dayOf = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

export type EarningRow = { id: number; start: string; end: string; amount: number; tips: number; note: string | null };
export type Shift = { id: number; startedAt: Date; endedAt: Date | null; paidKm: number | null; note: string | null };

export async function getEarningRows(): Promise<EarningRow[]> {
  return read<EarningRow>("select id, period_start::text as start, period_end::text as end, amount::float as amount, tips::float as tips, note from journal.uber_earnings order by period_start");
}

export async function getShifts(limit = 100): Promise<Shift[]> {
  const r = await read<{ id: number; started_at: Date; ended_at: Date | null; paid_km: number | null; note: string | null }>(
    "select id, started_at, ended_at, paid_km::float as paid_km, note from journal.shifts order by started_at desc limit $1",
    [limit],
  );
  return r.map((x) => ({ id: x.id, startedAt: x.started_at, endedAt: x.ended_at, paidKm: x.paid_km, note: x.note }));
}

/** The part of an entry that falls inside [from, to], spread evenly over the entry's days. */
export function share(e: Pick<EarningRow, "start" | "end" | "amount" | "tips">, from: string, to: string, key: "amount" | "tips") {
  const a = e.start > from ? e.start : from;
  const b = e.end < to ? e.end : to;
  if (b < a) return 0;
  return (e[key] * daysBetween(a, b)) / daysBetween(e.start, e.end);
}

export type Period = "week" | "month" | "year";
export function periodRange(p: Period) {
  const now = today();
  if (p === "year") return { from: `${now.slice(0, 4)}-01-01`, to: now, label: "This year" };
  if (p === "month") return { from: `${now.slice(0, 7)}-01`, to: now, label: "This month" };
  // The week so far, Monday to today.
  const dow = (new Date(`${now}T12:00:00Z`).getUTCDay() + 6) % 7;
  return { from: addDays(now, -dow), to: now, label: "This week" };
}

export function weeklyEarnings(entries: EarningRow[]) {
  const wk = periodRange("week");
  return entries.reduce((s, e) => s + share(e, wk.from, wk.to, "amount") + share(e, wk.from, wk.to, "tips"), 0);
}

export async function getEarningsPage(period: Period) {
  const { from, to, label } = periodRange(period);
  const [entries, shifts, drives, settings, money] = await Promise.all([getEarningRows(), getShifts(), getAllDrives(), getSettings(), getHomeMoney().catch(() => null)]);
  const uber = drives.filter((d) => d.tag === "uber");
  const inRange = (d: { start: Date }) => dayOf(d.start) >= from && dayOf(d.start) <= to;
  const uberIn = uber.filter(inRange);
  const uberKm = uberIn.reduce((s, d) => s + d.km, 0);
  const driveHours = uberIn.reduce((s, d) => s + d.minutes, 0) / 60;

  // Hours: shifts when there are any in the period, otherwise the time spent driving in Uber-tagged drives.
  const shiftsIn = shifts.filter((s) => dayOf(s.startedAt) >= from && dayOf(s.startedAt) <= to);
  const shiftHours = shiftsIn.reduce((s, x) => s + ((x.endedAt ?? new Date()).getTime() - x.startedAt.getTime()) / 3_600_000, 0);
  const hours = shiftHours > 0 ? shiftHours : driveHours;
  const hoursFrom = shiftHours > 0 ? "shifts" : "Uber-tagged drives";

  const earned = entries.reduce((s, e) => s + share(e, from, to, "amount"), 0);
  const tips = entries.reduce((s, e) => s + share(e, from, to, "tips"), 0);
  const elecPerKm = money?.basis.elecPerKm ?? 0;
  const elec = uberKm * elecPerKm;
  const gross = earned + tips;

  // Item 43: earnings per hour by weekday (daily totals only, so no hour-of-day grid).
  const wdEarn = Array<number>(7).fill(0);
  const wdHours = Array<number>(7).fill(0);
  for (const e of entries) for (let d = e.start; d <= e.end; d = addDays(d, 1)) wdEarn[new Date(`${d}T12:00:00Z`).getUTCDay()] += (e.amount + e.tips) / daysBetween(e.start, e.end);
  for (const d of uber) wdHours[localParts(d.start).dow] += d.minutes / 60;

  // Item 46: weekly goal.
  const goal = sNum(settings, "uber_weekly_goal");
  const weekEarned = weeklyEarnings(entries);

  // Item 45: dead km per shift = km driven inside the shift minus the km the owner marks as paid.
  const shiftRows = shifts.slice(0, 30).map((s) => {
    const end = s.endedAt ?? new Date();
    const km = drives.filter((d) => d.start >= s.startedAt && d.start <= end).reduce((a, d) => a + d.km, 0);
    return { ...s, km, dead: s.paidKm != null ? Math.max(0, km - s.paidKm) : null };
  });
  const open = shifts.find((s) => s.endedAt == null) ?? null;

  return {
    from, to, label, earned, tips, gross, hours, hoursFrom, uberKm, elec, elecPerKm,
    perHour: hours > 0 ? gross / hours : null,
    perHourNet: hours > 0 ? (gross - elec) / hours : null,
    perKm: uberKm > 0 ? gross / uberKm : null,
    weekday: wdEarn.map((e, i) => ({ dow: i, earned: e, hours: wdHours[i], perHour: wdHours[i] > 0.5 ? e / wdHours[i] : null })),
    goal, weekEarned, shiftRows, open,
  };
}

// ---------- item 44: shifts ----------

/** Ends a shift that was forgotten: once the car has been parked at home for 30 minutes after the last drive in it. */
export async function autoEndShift() {
  const [open] = await read<{ id: number; started_at: Date }>("select id, started_at from journal.shifts where ended_at is null limit 1");
  if (!open) return null;
  const drives = (await getAllDrives()).filter((d) => d.end >= open.started_at);
  const last = [...drives].sort((a, b) => b.end.getTime() - a.end.getTime())[0];
  if (last && last.to === "Home" && Date.now() - last.end.getTime() > 30 * 60_000) {
    await write("update journal.shifts set ended_at = $2 where id = $1 and ended_at is null", [open.id, last.end]);
    return open.id;
  }
  return null;
}

/** Drives inside a shift are tagged Uber automatically, unless the owner already tagged them. */
export async function tagShiftDrives() {
  // Two steps on purpose: TeslaMate's drives can only be read with the read-only login,
  // and the journal's tags can only be written with the write login.
  const rows = await read<{ id: number }>(
    `select d.id from drives d
       join journal.shifts s on d.start_date >= s.started_at and d.start_date <= coalesce(s.ended_at, now())
      where d.end_date is not null`,
  );
  if (!rows.length) return 0;
  await write(
    `insert into journal.drive_tags (drive_id, tag, source)
     select unnest($1::int[]), 'uber', 'auto' on conflict (drive_id) do nothing`,
    [rows.map((r) => r.id)],
  );
  return rows.length;
}

// ---------- item 47: statement import ----------

export type ImportRow = { date: string; amount: number; tips: number; key: string };

const hashOf = (r: ImportRow) => createHash("sha1").update(`${r.date}|${r.amount.toFixed(2)}|${r.tips.toFixed(2)}|${r.key}`).digest("hex");

export async function importStatus(rows: ImportRow[]) {
  // Identical rows inside one file are kept apart by their order, so two real trips of the same fare both import.
  const counts = new Map<string, number>();
  const withHash = rows.map((r) => {
    const base = hashOf(r);
    const n = counts.get(base) ?? 0;
    counts.set(base, n + 1);
    return { ...r, hash: createHash("sha1").update(`${base}#${n}`).digest("hex") };
  });
  const hashes = withHash.map((r) => r.hash);
  const seen = hashes.length ? await read<{ h: string }>("select import_hash as h from journal.uber_earnings where import_hash = any($1::text[])", [hashes]) : [];
  const set = new Set(seen.map((x) => x.h));
  return withHash.map((r) => ({ ...r, duplicate: set.has(r.hash) }));
}

export async function commitImport(rows: ImportRow[]) {
  const st = await importStatus(rows);
  let added = 0;
  let skipped = 0;
  for (const r of st) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !(r.amount >= 0) || r.amount > 50_000 || !(r.tips >= 0)) {
      skipped++;
      continue;
    }
    const done = await write<{ id: number }>(
      `insert into journal.uber_earnings (period_start, period_end, amount, tips, note, import_hash)
       values ($1, $1, $2, $3, 'Imported from a statement', $4) on conflict (import_hash) do nothing returning id`,
      [r.date, r.amount, r.tips, r.hash],
    );
    if (done.length) added++;
    else skipped++;
  }
  return { added, skipped };
}

// ---------- item 48: tax summary ----------

export async function getTaxSummary(year: number) {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [drives, entries, expenses] = await Promise.all([
    getAllDrives(),
    getEarningRows(),
    read<{ category: string; total: number }>("select category, sum(amount)::float as total from journal.expenses where spent_on between $1 and $2 group by 1 order by 2 desc", [from, to]),
  ]);
  const inYear = drives.filter((d) => dayOf(d.start) >= from && dayOf(d.start) <= to);
  const totalKm = inYear.reduce((s, d) => s + d.km, 0);
  const businessKm = inYear.filter((d) => d.tag === "uber").reduce((s, d) => s + d.km, 0);
  return {
    year, from, to, totalKm, businessKm,
    share: totalKm > 0 ? businessKm / totalKm : 0,
    earned: entries.reduce((s, e) => s + share(e, from, to, "amount"), 0),
    tips: entries.reduce((s, e) => s + share(e, from, to, "tips"), 0),
    expenses,
  };
}
