"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { AlertCircle, Banknote, Check, Download, ListChecks, Plus, Receipt, Zap } from "lucide-react";

import { Btn, Card, EmptyState, InfoButton, RowMenu, SelectMenu, Sheet, Switch, TextField } from "@/components/kit";
import { DailyCoverThumb } from "@/components/views/daily-cover-thumb";
import { between, MAX_BULK, overLimit, pairsToKeep, rowId, selectableKind, toggled } from "@/lib/bulk-select";
import { csvCell } from "@/lib/csv";
import { ENTRY_LABEL, type EntryKind } from "@/lib/entry-confidence";
import { ledgerAmount, ledgerWeek, type LedgerGap, type LedgerKind, type LedgerRow, type LedgerWeek } from "@/lib/ledger";
import { useDiscreet, useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import { undoEntryReceipt } from "../../undo-actions";
import { deleteFromLedger, deleteManyFromLedger, keepBoth } from "../ledger-actions";
import { EarningsSheet, ExpenseSheet } from "./entry-sheets";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "earnings", label: "Earnings" },
  { value: "expenses", label: "Expenses" },
  { value: "loan", label: "Loan" },
  { value: "energy", label: "Energy" },
] as const;
type Filter = (typeof FILTERS)[number]["value"] | Exclude<EntryKind, "earnings" | "expenses">;
type Item = { row: LedgerRow; day: string | null } | { gap: LedgerGap; day: string };
type Month = { key: string; label: string };

const LABEL = { ...ENTRY_LABEL, earnings: "Earnings", expenses: "Expenses", tips: "Tips" };
const ICONS = { earnings: Banknote, tips: Banknote, expenses: Receipt, homeEnergy: Zap, chargeCost: Zap, landlordRate: Zap, placeRate: Zap };
const TOTAL_KINDS = ["earnings", "tips", "expenses", "homeEnergy", "chargeCost"] as const;

function matchesKind(kind: LedgerKind, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "energy") return kind !== "earnings" && kind !== "tips" && kind !== "expenses";
  return kind === filter || (kind === "tips" && filter === "earnings");
}

function matchesSearch(row: LedgerRow, query: string, hidden: boolean, privacy: boolean) {
  if (!query) return true;
  if (!privacy && row.note?.toLowerCase().includes(query)) return true;
  if (hidden) return false;
  const digits = query.replace(/[$,\s]/g, "");
  return /^\d+(\.\d*)?$/.test(digits) &&
    (row.amount.toFixed(row.kind === "landlordRate" || row.kind === "placeRate" ? 4 : 2).includes(digits) || String(row.amount) === digits);
}

function sums(items: Item[], month: string) {
  const total: Partial<Record<LedgerKind, number>> = {};
  for (const item of items) {
    if ("row" in item) {
      const { row } = item;
      total[row.kind] = (total[row.kind] ?? 0) + (row.monthly?.[month] ?? row.amount);
    }
  }
  return TOTAL_KINDS.flatMap((kind) => total[kind] == null ? [] : [{ kind, amount: total[kind] }]);
}

function exportCsv(items: Item[], privacy: boolean, hidden: boolean) {
  const lines: (string | number)[][] = [
    ["Start date", "End date", "Kind", "Amount", "Unit", "Note", "Added (Demo region)", "History"],
    ...items.map((item): (string | number)[] => {
      if ("gap" in item) return [item.day, item.day, "Earnings gap", "", "", `${item.gap.count} Uber-tagged drives`, "", ""];
      const { row } = item;
      const unit = row.kind === "homeEnergy" ? "kWh" : row.kind === "placeRate" || row.kind === "landlordRate" ? "CAD/kWh" : "CAD";
      return [row.start ?? "", row.end ?? "", row.label, hidden && unit !== "kWh" ? "" : row.amount, unit,
        privacy ? "" : hidden ? (row.note ?? "").replace(/[−-]?\$\s?\d[\d,]*(?:\.\d+)?/g, "$•••") : row.note ?? "", row.added ?? "", row.markers.join(", ")];
    }),
  ];
  const url = URL.createObjectURL(new Blob([`\uFEFF${lines.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "journal-ledger.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Ledger({ rows, gaps, months, weeks, initialKind, today, addEarnings = false, coverDays = {}, closedWeeks = [] }: {
  rows: LedgerRow[]; gaps: LedgerGap[]; months: Month[]; weeks: LedgerWeek[]; initialKind?: EntryKind; today: string; addEarnings?: boolean; coverDays?: Record<string, string>; closedWeeks?: string[];
}) {
  const privacy = usePrivacy();
  const discreet = useDiscreet();
  const [shortcutClosed, setShortcutClosed] = useState(false);
  const hideAmounts = useHideAmounts();
  const hidden = hideAmounts || privacy;
  const [filter, setFilter] = useState<Filter>(initialKind ?? "all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [month, setMonth] = useState("");
  const [sort, setSort] = useState<"period" | "added">("period");
  const [search, setSearch] = useState("");
  const [check, setCheck] = useState(false);
  const [book, setBook] = useState(false);
  const showGapsId = useId();
  const [showGaps, setShowGaps] = useState(false);
  const [edit, setEdit] = useState<LedgerRow | null>(null);
  const [earnFor, setEarnFor] = useState<string | null>(null);
  const [addExpense, setAddExpense] = useState(false);
  const [remove, setRemove] = useState<LedgerRow | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [pending, run] = useTransition();
  // Select many (item 28): shift-click, or press and hold on a phone, then delete or mark several as checked together.
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirmMany, setConfirmMany] = useState(false);
  const hold = useRef<number | null>(null);
  const last = useRef<string | null>(null);
  const query = privacy ? "" : search.trim().toLowerCase();
  const activePairs = (row: LedgerRow) => row.duplicates.filter(({ id }) => !kept.includes(id));
  const checkCount = new Set(rows.flatMap((row) => activePairs(row).map(({ id }) => id))).size;
  const items: Item[] = rows.filter((row) => matchesKind(row.kind, filter) && matchesSearch(row, query, hidden, privacy)
    && (!check || activePairs(row).length > 0)
    && (!month || (row.monthly ? Object.hasOwn(row.monthly, month) : row.start?.slice(0, 7) === month)))
    .map((row) => ({ row, day: sort === "added" ? row.addedDay : row.start }));
  if (showGaps && !check && !query && (filter === "all" || filter === "earnings")) {
    for (const gap of gaps) if (!month || gap.day.startsWith(month)) items.push({ gap, day: gap.day });
  }
  items.sort((a, b) => (b.day ?? "").localeCompare(a.day ?? "") ||
    (("row" in b ? b.row.addedOrder : 0) - ("row" in a ? a.row.addedOrder : 0)));
  const selectableIds = items.flatMap((item) => ("row" in item && selectableKind(item.row.kind) ? [rowId(item.row.kind, item.row.key)] : []));
  const pick = (id: string, shift: boolean) => {
    setSelecting(true);
    const anchor = last.current;
    setPicked((prev) => (shift && anchor ? new Set([...prev, ...between(selectableIds, anchor, id)]) : toggled(prev, id)));
    last.current = id;
  };
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
    last.current = null;
  };
  const pickedRows = rows.filter((row) => picked.has(rowId(row.kind, row.key)));
  const pairs = pairsToKeep(pickedRows.map((row) => ({ kind: row.kind, key: row.key, pairs: activePairs(row) })));
  const removeMany = () => run(async () => {
    const result = await deleteManyFromLedger(pickedRows.map(({ kind, key }) => ({ kind, key })));
    const undoId = result.undoId;
    if (!result.ok || !undoId) { toast.error(result.message); return; }
    setConfirmMany(false);
    stopSelecting();
    toast(result.message, { duration: 10000, action: { label: "Undo", onClick: async () => {
      const undone = await undoEntryReceipt(undoId);
      if (undone.ok) toast.success(undone.message);
      else toast.error(undone.message);
    } } });
  });
  const markChecked = () => run(async () => {
    let done = 0;
    for (const pair of pairs) {
      const result = await keepBoth(pair.kind, pair.key, pair.other);
      if (result.ok) { done++; setKept((ids) => [...ids, pair.id]); }
    }
    if (done) { toast.success(`${done} ${done === 1 ? "pair" : "pairs"} marked as checked.`); stopSelecting(); }
    else toast.error("Couldn't mark those as checked.");
  });
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const week = ledgerWeek(item.day);
    const list = groups.get(week) ?? [];
    list.push(item);
    groups.set(week, list);
  }
  const weekLabels = new Map(weeks.map(({ key, label }) => [key, label]));
  const totals = sums(items, month);
  const format = (kind: LedgerKind, value: number) => ledgerAmount(kind, value, hidden);
  const running = new Map<string, number>();
  let net = 0;
  if (book) for (const [week, entries] of [...groups].reverse()) {
    for (const { kind, amount } of sums(entries, month)) {
      if (kind === "earnings" || kind === "tips") net += amount;
      if (kind === "expenses") net -= amount;
    }
    running.set(week, net);
  }
  const removeEntry = (row: LedgerRow) => run(async () => {
    const result = await deleteFromLedger(row.kind, row.key);
    const undoId = result.undoId;
    if (!result.ok || !undoId) { toast.error(result.message); return; }
    setRemove(null);
    toast(result.message, { duration: 8000, action: { label: "Undo", onClick: async () => {
      const undone = await undoEntryReceipt(undoId);
      if (undone.ok) toast.success(undone.message);
      else toast.error(undone.message);
    } } });
  });

  return (
    <>
      <Card title="Entry history" info={<InfoButton title="Ledger totals"><p>Totals cover the visible entries. Earnings and tips that span a month boundary are spread across their dates using the Earnings page’s rule. Rates have no subtotal.</p></InfoButton>}>
        <div className="grid gap-3 md:grid-cols-2">
          {!privacy && <TextField aria-label="Search amount or note" label="Search amount or note" placeholder={hidden ? "Search notes" : "Search amount or note"} value={search} onChange={(event) => setSearch(event.target.value)} />}
          <SelectMenu label="Period" value={month} onChange={setMonth} options={[{ value: "", label: "All dates" }, ...months.map(({ key, label }) => ({ value: key, label }))]} />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn variant="primary" onClick={() => setEarnFor("")}><Plus aria-hidden />Add earnings</Btn>
          <Btn onClick={() => setAddExpense(true)}><Plus aria-hidden />Add expense</Btn>
          <Btn aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>Filters and view</Btn>
          <Btn variant="plain" aria-pressed={selecting} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}><ListChecks aria-hidden />{selecting ? "Done selecting" : "Select"}</Btn>
        </div>
        <fieldset className="mt-2 flex min-w-0 flex-wrap gap-2">
          <legend className="sr-only">Applied filters</legend>
          {filter !== "all" && <Btn onClick={() => setFilter("all")}>{FILTERS.find(option => option.value === filter)?.label ?? (initialKind && ENTRY_LABEL[initialKind])} &times;</Btn>}
          {check && <Btn onClick={() => setCheck(false)}>Possible duplicates &times;</Btn>}
          {showGaps && <Btn onClick={() => setShowGaps(false)}>Earnings gaps &times;</Btn>}
        </fieldset>
        <Sheet open={filtersOpen} onOpenChange={setFiltersOpen} title="Ledger filters and view">
          <div className="grid gap-3">
          <label className="grid gap-1">Entry kind
            <select className="min-h-11 rounded-lg bg-surface-2 px-3" value={filter} onChange={event => setFilter(event.target.value as Filter)}>
              {FILTERS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              {initialKind && !FILTERS.some(option => option.value === initialKind) && <option value={initialKind}>{ENTRY_LABEL[initialKind]}</option>}
            </select>
          </label>
          <SelectMenu label="Sort entries" value={sort} onChange={(value) => setSort(value === "added" ? "added" : "period")} options={[{ value: "period", label: "By day it was for" }, { value: "added", label: "By when I added it" }]} />
          <Btn aria-pressed={check} onClick={() => setCheck(!check)} variant={check ? "primary" : "secondary"}>Check these · {checkCount}</Btn>
          <Btn aria-pressed={book} onClick={() => setBook(!book)} variant={book ? "primary" : "secondary"}>Ledger book{book && " ✓"}</Btn>
          <div className="flex min-h-11 items-center gap-1 pr-2 t-subhead"><Switch id={showGapsId} checked={showGaps} onCheckedChange={setShowGaps} /><label htmlFor={showGapsId} className="inline-flex min-h-11 items-center">Show days with no earnings</label></div>
          <Btn onClick={() => exportCsv(items, privacy, hidden)} disabled={!items.length}><Download aria-hidden />CSV</Btn>
          <Btn onClick={() => setFiltersOpen(false)}>Done</Btn>
          </div>
        </Sheet>
      </Card>

      <Card title={month ? `${months.find((option) => option.key === month)?.label ?? month} totals` : "Running totals"}>
        {totals.length ? <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {totals.map(({ kind, amount }) => <div key={kind}><dt className="t-label text-text-2">{LABEL[kind]}</dt><dd className="t-title-2 figure">{format(kind, amount)}</dd></div>)}
        </dl> : <p className="t-subhead text-text-2">No amounts to total for this view.</p>}
      </Card>

      {!items.length && <Card><EmptyState>{filter === "loan" ? "No extra loan payments are recorded in the Journal." : check ? "No possible duplicates match this view." : "No entries match this view."}</EmptyState></Card>}
      {Array.from(groups, ([week, list]) => (
        <Card key={week} title={weekLabels.get(week) ?? "Date unknown"} className={book ? "ledger-book" : undefined}>
          {closedWeeks.includes(week) && <Link href={`/money/week-review?day=${week}`} className="mb-2 inline-flex min-h-11 w-fit items-center rounded-full border border-good px-3 text-sm font-semibold text-good">Week closed</Link>}
          {coverDays[week] && <DailyCoverThumb day={coverDays[week]} />}
          <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 t-footnote text-text-2">
            {sums(list, month).map(({ kind, amount }) => <span key={kind}>{LABEL[kind]} {format(kind, amount)}</span>)}
          </p>
          {book && <p className="ledger-book-balance mb-3 rounded-lg border px-3 py-2 text-sm">
            Running earnings and tips minus expenses in this view <strong className="ml-1 tabular-nums">{format("earnings", running.get(week) ?? 0)}</strong>
          </p>}
          <ul className="divide-y divide-separator border-t border-separator">
            {list.map((item) => {
              if ("gap" in item) return <li key={item.day} className="flex items-center justify-between gap-3 py-2 t-subhead text-text-2">
                <p>{item.gap.label} · {item.gap.count} Uber {item.gap.count === 1 ? "trip" : "trips"} with no earnings entered.</p>
                <Btn onClick={() => setEarnFor(item.day)} aria-label={`Add earnings for ${item.gap.label}`}>Add</Btn>
              </li>;
              const { row } = item;
              const Icon = ICONS[row.kind];
              const duplicate = activePairs(row)[0];
              const canEdit = row.kind === "earnings" || row.kind === "tips" || row.kind === "expenses";
              const id = rowId(row.kind, row.key);
              const canPick = selectableKind(row.kind);
              const displayAmount = format(row.kind, row.amount);
              return (
                // biome-ignore lint/a11y/useKeyWithClickEvents: shift-click and press-and-hold are extra ways in; the Select button and each row's checkbox button are the keyboard route
                <li key={`${row.kind}:${row.key}`} className="py-3" data-picked={picked.has(id) ? "" : undefined}
                  onClick={(event) => {
                    if (!canPick || (event.target as HTMLElement).closest("button, a, input, [role=menuitem]")) return;
                    if (selecting || event.shiftKey) pick(id, event.shiftKey);
                  }}
                  onPointerDown={(event) => {
                    if (!canPick || selecting || event.pointerType !== "touch" || (event.target as HTMLElement).closest("button, a, input")) return;
                    hold.current = window.setTimeout(() => { pick(id, false); hold.current = null; }, 550);
                  }}
                  onPointerUp={() => hold.current && window.clearTimeout(hold.current)}
                  onPointerMove={() => hold.current && window.clearTimeout(hold.current)}
                  onPointerCancel={() => hold.current && window.clearTimeout(hold.current)}>
                  <div className="flex items-start gap-3">
                    {selecting && canPick
                      ? <button type="button" aria-pressed={picked.has(id)} aria-label={`Select ${row.label}, ${row.period}`} onClick={(event) => pick(id, event.shiftKey)} className="-m-1 grid size-11 shrink-0 place-items-center rounded-lg">
                        <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border ${picked.has(id) ? "border-transparent bg-champagne text-on-accent" : "border-text-3"}`}>{picked.has(id) && <Check className="size-4" strokeWidth={2.5} />}</span>
                      </button>
                      : <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-text-2"><Icon className="size-4" aria-hidden /></span>}
                    <div className="min-w-0 flex-1">
                      <p className="t-headline break-words">{row.kind === "expenses" ? `Expense · ${row.label}` : row.label}</p>
                      <p className="t-subhead break-words text-text-2">{row.period}</p>
                      {!privacy && row.note && <p className="t-subhead break-words">{row.note}</p>}
                      <p className="t-footnote text-text-2">{row.added ? `Added ${row.added}` : "Added date unknown"}{row.markers.length ? ` · ${row.markers.join(" · ")}` : ""}</p>
                    </div>
                    <span data-ledger-expense={row.kind === "expenses" ? "" : undefined} className="shrink-0 t-headline tabular-nums">{displayAmount}</span>
                    {canEdit && <RowMenu label={row.label}
                      onEdit={() => setEdit(row.kind === "tips" ? rows.find((entry) => entry.key === row.key && entry.kind === "earnings") ?? null : row)}
                      onDelete={row.kind === "tips" ? undefined : () => removeEntry(row)} />}
                  </div>
                  {duplicate && <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-warn/10 px-3 py-2">
                    <p className="mr-auto flex items-center gap-2 t-footnote"><AlertCircle className="size-4 text-warn" aria-hidden />Possible duplicate · {duplicate.period}</p>
                    <Btn disabled={pending} onClick={() => run(async () => {
                      const result = await keepBoth(row.kind, row.key, duplicate.other);
                      if (result.ok) { setKept((ids) => [...ids, duplicate.id]); toast.success(result.message); }
                      else toast.error(result.message);
                    })}>Keep both</Btn>
                    <Btn variant="destructive" onClick={() => setRemove(row)}>Delete one</Btn>
                  </div>}
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      <EarningsSheet open={earnFor !== null || edit?.kind === "earnings" || (addEarnings && !shortcutClosed && !discreet)} onOpenChange={(open) => {
        if (open) return;
        setEarnFor(null);
        setEdit(null);
        if (addEarnings && !shortcutClosed) {
          setShortcutClosed(true);
          const url = new URL(window.location.href);
          url.searchParams.delete("add");
          window.history.replaceState(null, "", url);
        }
      }} today={today}
        forDay={earnFor ?? undefined} entry={edit?.kind === "earnings" && edit.start && edit.end ? {
          id: Number(edit.key), start: edit.start, end: edit.end, amount: edit.amount, note: edit.note, tips: rows.find((row) => row.kind === "tips" && row.key === edit.key)?.amount,
        } : undefined} />
      <ExpenseSheet open={addExpense || edit?.kind === "expenses"} onOpenChange={(open) => { if (!open) { setAddExpense(false); setEdit(null); } }} today={today}
        entry={edit?.kind === "expenses" && edit.start ? { id: Number(edit.key), day: edit.start, amount: edit.amount, note: edit.note, category: edit.category ?? "other" } : undefined} />
      <Sheet open={!!remove} onOpenChange={(open) => { if (!open && !pending) setRemove(null); }} title="Delete this entry?">
        {remove && <div className="space-y-4">
          <p>{remove.label} · {format(remove.kind, remove.amount)} · {remove.period}</p>
          <div className="flex flex-wrap gap-2">
            <Btn disabled={pending} onClick={() => setRemove(null)}>Cancel</Btn>
            <Btn variant="destructive" disabled={pending} onClick={() => removeEntry(remove)}>Delete entry</Btn>
          </div>
        </div>}
      </Sheet>
      {selecting && (
        <div role="toolbar" aria-label="Selected entries" className="material float-shadow fixed inset-x-3 z-40 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-3xl p-2 pl-5" style={{ bottom: "calc(92px + env(safe-area-inset-bottom))" }}>
          <span className="t-subhead flex-1 tabular-nums" aria-live="polite">{picked.size} selected{overLimit(picked.size) ? ` (most ${MAX_BULK} at a time)` : ""}</span>
          {pairs.length > 0 && <Btn disabled={pending} onClick={markChecked}>Mark checked</Btn>}
          <Btn variant="destructive" disabled={picked.size === 0 || overLimit(picked.size) || pending} onClick={() => setConfirmMany(true)}>Delete</Btn>
          <Btn disabled={picked.size === 0} onClick={() => { setPicked(new Set()); last.current = null; }}>Clear</Btn>
          <Btn onClick={stopSelecting}>Done</Btn>
        </div>
      )}
      <Sheet open={confirmMany} onOpenChange={(open) => { if (!open && !pending) setConfirmMany(false); }} title={`Delete ${picked.size} ${picked.size === 1 ? "entry" : "entries"}?`}>
        <div className="space-y-4">
          <ul className="grid gap-1 text-sm" data-private>{pickedRows.map((row) => <li key={rowId(row.kind, row.key)}>{row.label} · {format(row.kind, row.amount)} · {row.period}</li>)}</ul>
          <p className="t-footnote text-text-2">You can undo this for a short time right after.</p>
          <div className="flex flex-wrap gap-2">
            <Btn disabled={pending} onClick={() => setConfirmMany(false)}>Cancel</Btn>
            <Btn variant="destructive" disabled={pending} onClick={removeMany}>Delete {picked.size === 1 ? "entry" : "entries"}</Btn>
          </div>
        </div>
      </Sheet>
    </>
  );
}
