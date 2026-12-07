import "server-only";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { QueryResultRow } from "pg";

import { ENTRY_LABEL, EXPENSE_LABELS, isEntryDay, type EntryCheck, type EntryDraft, type EntryKind, type EntryState, type EntryView } from "@/lib/entry-confidence";
import { ledgerWeek, type LedgerRow } from "@/lib/ledger";

import { read, writeTx } from "./db";
import { getAllDrives, localDay } from "./drive-data";
import { getSettings, sNum, sStr, today, TZ } from "./journal-data";
import { sealUndo } from "./undo-token";
import { getEarningRows, share, weeklyEarnings } from "./uber";

const TABLE = {
  earnings: "uber_earnings",
  expenses: "expenses",
  homeEnergy: "home_energy",
  chargeCost: "charge_costs",
  placeRate: "place_prices",
  landlordRate: "price_history",
};

const SOURCES = {
  earnings: "select id::text as key, period_start as start, period_end as finish, amount, note, created_at as added, tips, null::text as category from journal.uber_earnings",
  expenses: "select id::text as key, spent_on as start, spent_on as finish, amount, note, created_at as added, 0 as tips, category from journal.expenses",
  homeEnergy: "select id::text as key, period_start as start, period_end as finish, kwh as amount, note, created_at as added, 0 as tips, null::text as category from journal.home_energy",
  chargeCost: `select c.charging_process_id::text as key, d.day as start, d.day as finish, c.cost as amount,
    c.note, a.at as added, 0 as tips, null::text as category
    from journal.charge_costs c
    left join charging_processes p on p.id = c.charging_process_id
    cross join lateral (select (p.start_date at time zone 'UTC' at time zone $1)::date as day) d
    left join lateral (select at from journal.activity_log where tbl = 'charge_costs' and row_key = c.charging_process_id::text and op = 'INSERT' order by id desc limit 1) a on true`,
  placeRate: `select p.address_id::text as key, null::date as start, null::date as finish,
    p.price_per_kwh as amount, p.note, a.at as added, 0 as tips, null::text as category
    from journal.place_prices p
    left join lateral (select at from journal.activity_log where tbl = 'place_prices' and row_key = p.address_id::text and op = 'INSERT' order by id desc limit 1) a on true`,
  landlordRate: `select p.id::text as key, p.effective_from as start, p.effective_from as finish,
    p.price as amount, p.note, a.at as added, 0 as tips, null::text as category
    from journal.price_history p
    left join lateral (select at from journal.activity_log where tbl = 'price_history' and row_key = p.id::text and op = 'INSERT' order by id desc limit 1) a on true
    where p.kind = 'landlord'`,
};

type Row = {
  key: string; start: string | null; end: string | null; amount: number;
  note: string | null; added: Date | null; tips: number; category: string | null;
};

const shortDay = (day: string, weekday = false) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", {
  timeZone: "UTC", month: "short", day: "numeric", ...(weekday ? { weekday: "short" } : {}),
});

function addedTime(date: Date | null) {
  return date?.toLocaleString("en-CA", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) ?? null;
}

function periodLabel(kind: EntryKind, start: string | null, end: string | null) {
  if (!start) return kind === "placeRate" ? "for a charging place" : "charge date unknown";
  if (kind === "landlordRate") return `from ${shortDay(start, true)}`;
  return `for ${end && start !== end ? `${shortDay(start)} – ${shortDay(end)}` : shortDay(start, true)}`;
}

function view(kind: EntryKind, row: Row): EntryView {
  return {
    key: row.key,
    label: row.category ? EXPENSE_LABELS[row.category] ?? ENTRY_LABEL[kind] : ENTRY_LABEL[kind],
    period: periodLabel(kind, row.start, row.end),
    added: addedTime(row.added),
    amount: row.amount,
    tips: row.tips,
    note: row.note,
  };
}

function source(kind: EntryKind) {
  return { sql: SOURCES[kind], params: kind === "chargeCost" ? [TZ] : [] };
}

export async function lastEntries(kind: EntryKind, n: number | null): Promise<EntryView[]> {
  const { sql, params } = source(kind);
  const rows = await read<Row>(
    `select key, start::text, finish::text as end, amount, note, added, tips, category
       from (${sql}) e order by added desc nulls last, start desc nulls last, key::bigint desc limit $${params.length + 1}`,
    [...params, n],
  );
  return rows.map((row) => view(kind, row));
}

function parseHistory(row: { added: Date | null; edits: number; changed: Date | null; note: string | null }) {
  return { added: addedTime(row.added), edits: row.edits, changed: addedTime(row.changed), note: row.note };
}

export async function entryHistory(kind: EntryKind, key: number) {
  const { sql, params } = source(kind);
  const [row] = await read<Parameters<typeof parseHistory>[0]>(
    `select e.added, e.note, count(a.id)::int as edits, max(a.at) as changed
       from (${sql}) e left join journal.activity_log a
       on a.tbl = $${params.length + 1} and a.row_key = e.key and a.op = 'UPDATE' and a.undone_at is null
         and (e.added is null or a.at >= e.added)
       where e.key = $${params.length + 2} group by e.added, e.note`,
    [...params, TABLE[kind], String(key)],
  );
  return row ? parseHistory(row) : null;
}

export async function daysWithEarnings(n: number) {
  const end = Date.parse(`${today()}T12:00:00Z`);
  const entries = await getEarningRows();
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(end - (n - 1 - i) * 86_400_000);
    const day = date.toISOString().slice(0, 10);
    const matches = entries.filter((entry) => entry.start <= day && entry.end >= day);
    return {
      day, label: shortDay(day, true), number: date.getUTCDate(),
      amount: matches.length ? matches.reduce((sum, entry) => sum + share(entry, day, day, "amount"), 0) : null,
      estimated: matches.some((entry) => entry.start !== entry.end),
    };
  });
}

export async function chargeEntryDay(id: number) {
  const [row] = await read<{ day: string }>(
    "select (start_date at time zone 'UTC' at time zone $2)::date::text as day from charging_processes where id = $1",
    [id, TZ],
  );
  return row?.day ?? null;
}

function precision(kind: EntryKind) {
  return kind === "landlordRate" || kind === "placeRate" ? 4 : 2;
}

async function overlapping(draft: EntryDraft) {
  const { sql, params } = source(draft.kind);
  const values: unknown[] = [...params, draft.amount, precision(draft.kind)];
  const p = params.length;
  let period: string;
  if (draft.kind === "placeRate") {
    period = `key = $${values.push(String(draft.key))}`;
  } else {
    const finish = values.push(draft.end);
    const start = values.push(draft.start);
    period = `start <= $${finish}::date and finish >= $${start}::date`;
    if (draft.key != null && (draft.kind === "earnings" || draft.kind === "expenses")) {
      period += ` and key <> $${values.push(String(draft.key))}`;
    }
  }
  const rows = await read<Row & { exact: boolean }>(
    `select key, start::text, finish::text as end, amount, note, added, tips, category,
            amount = round($${p + 1}::numeric, $${p + 2}::int) as exact
       from (${sql}) e
      where ${period}
      order by exact desc, added desc nulls last, key::bigint desc`,
    values,
  );
  return rows;
}

export async function findDuplicates(draft: EntryDraft) {
  if (draft.amount == null) return null;
  const first = (await overlapping(draft))[0];
  return first?.exact ? view(draft.kind, first) : null;
}

export async function checkEntry(draft: EntryDraft): Promise<EntryCheck> {
  const { kind, start, end, amount } = draft;
  const validPeriod = isEntryDay(start) && isEntryDay(end) && start <= end;
  const { sql, params } = source(kind);
  const [matches, maximum, settings] = await Promise.all([
    amount != null && (validPeriod || kind === "placeRate") ? overlapping(draft) : [],
    amount != null ? read<{ amount: number | null }>(`select max(amount) as amount from (${sql}) e`, params) : [],
    kind === "earnings" && validPeriod ? getSettings() : {},
  ]);
  const largest = maximum[0]?.amount;
  const first = matches[0];
  const replacement = kind === "landlordRate" || kind === "placeRate"
    ? first
    : kind === "chargeCost" ? matches.find((row) => row.key === String(draft.key)) : undefined;
  let prior = 0;
  let estimated = false;
  for (const row of matches) {
    if (kind === "earnings" && row.start && row.end) {
      prior += share({ ...row, start: row.start, end: row.end }, start, end, "amount");
      estimated ||= row.start !== row.end && (row.start < start || row.end > end);
    } else {
      prior += row.amount;
    }
  }
  const startDate = sStr(settings, "uber_start_date", "");
  return {
    duplicate: first?.exact ? view(kind, first) : null,
    overlap: first && !first.exact && amount != null
      ? { period: periodLabel(kind, start || null, end || null), prior: replacement?.amount ?? prior, total: replacement ? null : prior + amount, estimated }
      : null,
    unusual: amount != null && largest != null && largest > 0 && amount > largest * 3 ? largest : null,
    dateWarning: validPeriod && kind !== "placeRate" ? [
      end > today() ? "This period includes a future date." : null,
      kind === "earnings" && startDate && start < startDate ? `This period begins before your Uber start date (${shortDay(startDate, true)}).` : null,
    ].filter(Boolean).join(" ") || null : null,
  };
}

type Query = <T extends QueryResultRow>(sql: string, params?: unknown[]) => Promise<T[]>;

/** Serialize saves for this entry kind so two simultaneous adds cannot both pass the check. */
export async function saveEntry(
  draft: EntryDraft,
  confirmed: boolean,
  save: (query: Query) => Promise<Row>,
  message: string,
): Promise<EntryState> {
  const result = await writeTx(async (q) => {
    const table = TABLE[draft.kind];
    await q(`lock table journal.${table} in share row exclusive mode`);
    const duplicate = await findDuplicates(draft);
    if (duplicate && !confirmed) return { ok: false, message: "Check the possible duplicate.", confirmation: duplicate } as const;
    const row = await save(q);
    const [activity] = await q<{ id: string; at: Date }>(
      `select id::text, at from journal.activity_log
         where tbl = $1 and row_key = $2 and at = now() and xmin = pg_current_xact_id()::xid
           and op in ('INSERT', 'UPDATE') order by id desc limit 1`,
      [table, row.key],
    );
    return { ok: true, message, receipt: {
      kind: draft.kind,
      entry: view(draft.kind, { ...row, added: activity?.at ?? row.added }),
      undoId: activity ? sealUndo([activity.id], true) : null,
    } } as const;
  });
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  if (draft.kind !== "earnings") return result;
  try {
    const [entries, settings] = await Promise.all([getEarningRows(), getSettings()]);
    return { ...result, receipt: { ...result.receipt, week: { earned: weeklyEarnings(entries), goal: sNum(settings, "uber_weekly_goal") } } };
  } catch {
    return result;
  }
}

export type SavedEntryRow = Row;

const LEDGER_KINDS = Object.keys(TABLE) as EntryKind[];
const CHECK_SETTING = "ledger_kept_duplicates";

function monthsBetween(start: string, end: string) {
  const date = new Date(`${start.slice(0, 7)}-01T12:00:00Z`);
  const months: { key: string; end: string }[] = [];
  while (date.toISOString().slice(0, 7) <= end.slice(0, 7)) {
    const key = date.toISOString().slice(0, 7);
    date.setUTCMonth(date.getUTCMonth() + 1);
    const last = new Date(date.getTime() - 86_400_000);
    months.push({ key, end: last.toISOString().slice(0, 10) });
  }
  return months;
}

async function ledgerRows(kind: EntryKind): Promise<LedgerRow[]> {
  const { sql, params } = source(kind);
  const table = params.length + 1;
  const rows = await read<Row & { imported: boolean; edited: boolean; restored: boolean }>(
    `select e.key, e.start::text, e.finish::text as end, e.amount, e.note, e.added, e.tips, e.category,
       ${kind === "earnings" ? "exists(select from journal.uber_earnings where id = e.key::int and import_hash is not null)" : "false"} as imported,
       coalesce(a.edited, false) as edited, coalesce(a.restored, false) as restored
       from (${sql}) e left join lateral (
         select bool_or(op = 'UPDATE' and undone_at is null and (e.added is null or at >= e.added)) as edited,
                bool_or(op = 'DELETE' and undone_at is not null) as restored
         from journal.activity_log where tbl = $${table} and row_key = e.key
       ) a on true`,
    [...params, TABLE[kind]],
  );
  return rows.flatMap((row) => {
    const base = {
      ...view(kind, row), start: row.start, end: row.end, addedDay: row.added ? localDay(row.added) : null,
      addedOrder: row.added?.getTime() ?? 0, category: row.category, duplicates: [],
      markers: [row.imported && "Imported", row.edited && "Edited", row.restored && "Restored"].filter((s): s is string => !!s),
    };
    if (kind !== "earnings" || !row.start || !row.end) return [{ ...base, kind }];
    const earning = { ...row, start: row.start, end: row.end };
    const periods = monthsBetween(earning.start, earning.end);
    const monthly = (key: "amount" | "tips") => Object.fromEntries(
      periods.map((month) => [month.key, share(earning, `${month.key}-01`, month.end, key)]),
    );
    const entries: LedgerRow[] = [{ ...base, kind, monthly: monthly("amount") }];
    if (row.tips) entries.push({ ...base, kind: "tips", label: "Tips", amount: row.tips, monthly: monthly("tips") });
    return entries;
  });
}

function duplicateId(a: LedgerRow, b: LedgerRow) {
  return createHash("sha256").update(JSON.stringify([
    a.kind, a.amount, ...[a, b].sort((x, y) => x.key.localeCompare(y.key)).map((row) => [row.key, row.start, row.end]),
  ])).digest("hex");
}

function ledgerDuplicates(rows: LedgerRow[], kept: Set<string>) {
  const byAmount = new Map<string, LedgerRow[]>();
  for (const row of rows) {
    if (!row.start || !row.end || row.kind === "tips") continue;
    const key = `${row.kind}:${row.amount}`;
    const matches = byAmount.get(key) ?? [];
    for (const match of matches) {
      if (match.start! > row.end || match.end! < row.start) continue;
      const id = duplicateId(row, match);
      if (kept.has(id)) continue;
      row.duplicates.push({ id, other: match.key, period: match.period });
      match.duplicates.push({ id, other: row.key, period: row.period });
    }
    matches.push(row);
    byAmount.set(key, matches);
  }
}

export async function getLedger() {
  const [groups, settings, drives] = await Promise.all([
    Promise.all(LEDGER_KINDS.map(ledgerRows)), getSettings(), getAllDrives(),
  ]);
  const rows = groups.flat();
  const kept = settings[CHECK_SETTING];
  ledgerDuplicates(rows, new Set(Array.isArray(kept) ? kept.filter((id): id is string => typeof id === "string") : []));
  const earnings = groups[0].filter((row) => row.kind === "earnings");
  const counts = new Map<string, number>();
  for (const drive of drives) {
    if (drive.tag !== "uber") continue;
    const day = localDay(drive.start);
    if (!earnings.some((row) => row.start! <= day && day <= row.end!)) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const gaps = [...counts].map(([day, count]) => ({ day, label: shortDay(day, true), count }));
  const months = [...new Set([...rows.flatMap((row) => row.monthly ? Object.keys(row.monthly) : row.start ? [row.start.slice(0, 7)] : []),
    ...gaps.map(({ day }) => day.slice(0, 7))])].sort().reverse().map((key) => ({
      key, label: new Date(`${key}-01T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", year: "numeric" }),
    }));
  const weeks = [...new Set([...rows.flatMap((row) => [row.start, row.addedDay]), ...gaps.map(({ day }) => day)].map(ledgerWeek))]
    .map((key) => ({ key, label: key ? `Week of ${shortDay(key)} · ${key.slice(0, 4)}` : "Date unknown" }));
  return { rows, gaps, months, weeks };
}

export async function keepLedgerPair(kind: EntryKind, first: string, second: string) {
  if (first === second || !/^\d+$/.test(first) || !/^\d+$/.test(second)) return false;
  return writeTx(async (q) => {
    await q(`lock table journal.${TABLE[kind]} in share row exclusive mode`);
    const rows = await ledgerRows(kind);
    ledgerDuplicates(rows, new Set());
    const pair = rows.find((row) => row.key === first)?.duplicates.find(({ other }) => other === second);
    if (!pair) return false;
    await q(`insert into journal.settings (key, value) values ($1, jsonb_build_array($2::text))
      on conflict (key) do update set value = settings.value || excluded.value
      where not (settings.value ? $2::text)`, [CHECK_SETTING, pair.id]);
    return true;
  });
}

/** Deletes several Ledger rows in one transaction and returns one undo receipt that restores them all, or null when none was found. */
export async function deleteLedgerRows(items: { kind: EntryKind; key: string }[]) {
  const clean = items.filter(({ key }) => /^\d+$/.test(key)).slice(0, 20);
  if (!clean.length) return null;
  return writeTx(async (q) => {
    const ids: string[] = [];
    for (const { kind, key } of clean) {
      const table = TABLE[kind];
      const column = kind === "chargeCost" ? "charging_process_id" : kind === "placeRate" ? "address_id" : "id";
      await q(`delete from journal.${table} where ${column} = $1${kind === "landlordRate" ? " and kind = 'landlord'" : ""}`, [key]);
      const [record] = await q<{ id: string }>(
        "select id::text from journal.activity_log where tbl = $1 and row_key = $2 and at = now() and xmin = pg_current_xact_id()::xid and op = 'DELETE' order by id desc limit 1",
        [table, key],
      );
      if (record) ids.push(record.id);
    }
    return ids.length ? { undoId: sealUndo(ids, true), removed: ids.length } : null;
  });
}

export async function deleteLedgerRow(kind: EntryKind, key: string) {
  if (!/^\d+$/.test(key)) return null;
  const table = TABLE[kind];
  const column = kind === "chargeCost" ? "charging_process_id" : kind === "placeRate" ? "address_id" : "id";
  return writeTx(async (q) => {
    await q(`delete from journal.${table} where ${column} = $1${kind === "landlordRate" ? " and kind = 'landlord'" : ""}`, [key]);
    const [record] = await q<{ id: string }>(
      "select id::text from journal.activity_log where tbl = $1 and row_key = $2 and at = now() and xmin = pg_current_xact_id()::xid and op = 'DELETE' order by id desc limit 1",
      [table, key],
    );
    return record ? sealUndo([record.id], true) : null;
  });
}
