"use client";

import { useState, useTransition } from "react";

import { Plus } from "lucide-react";
import { toast } from "@/lib/toast";

import { Btn, Card, EmptyState, List, Row, RowMenu } from "@/components/kit";

import { removeEntry } from "../actions";
import { CATEGORIES, type EarningsEntry, EarningsSheet, type ExpenseEntry, ExpenseSheet } from "./entry-sheets";

const cat = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? v;
const money = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", timeZone: "UTC" });

function useRemove(table: "earnings" | "expenses", id: number) {
  const [, start] = useTransition();
  return () =>
    start(async () => {
      const fd = new FormData();
      fd.set("table", table);
      fd.set("id", String(id));
      const r = await removeEntry(null, fd);
      if (r?.ok) toast.success("Removed");
      else toast.error(r?.message ?? "Couldn't remove it.");
    });
}

function EarningsEntryRow({ e, today }: { e: EarningsEntry; today: string }) {
  const [edit, setEdit] = useState(false);
  const remove = useRemove("earnings", e.id);
  const what = `${money(e.amount)} of earnings`;
  return (
    <>
      <Row
        label={e.start === e.end ? shortDay(e.start) : `${shortDay(e.start)} to ${shortDay(e.end)}`}
        sub={[e.tips ? `${money(e.tips)} tips` : null, e.note].filter(Boolean).join(" · ") || undefined}
        value={<span className="t-headline text-foreground">{money(e.amount)}</span>}
        right={<RowMenu label={what} onEdit={() => setEdit(true)} onDelete={remove} />}
        className="pr-1"
      />
      <EarningsSheet open={edit} onOpenChange={setEdit} today={today} entry={e} />
    </>
  );
}

function ExpenseEntryRow({ e, today }: { e: ExpenseEntry; today: string }) {
  const [edit, setEdit] = useState(false);
  const remove = useRemove("expenses", e.id);
  const what = `${cat(e.category)}, ${money(e.amount)}`;
  return (
    <>
      <Row
        label={cat(e.category)}
        sub={`${shortDay(e.day)}${e.note ? `, ${e.note}` : ""}`}
        value={<span className="t-headline text-foreground">{money(e.amount)}</span>}
        right={<RowMenu label={what} onEdit={() => setEdit(true)} onDelete={remove} />}
        className="pr-1"
      />
      <ExpenseSheet open={edit} onOpenChange={setEdit} today={today} entry={e} />
    </>
  );
}

/** Entries card: a primary Add button that opens a sheet, then the list with a "…" menu per entry. */
export function EarningsCard({ earnings, today, summary }: { earnings: EarningsEntry[]; today: string; summary?: React.ReactNode }) {
  const [add, setAdd] = useState(false);
  return (
    <Card title="Uber earnings" footer={undefined}>
      {summary}
      <Btn variant="primary" className="mb-4 w-full sm:w-auto" onClick={() => setAdd(true)}>
        <Plus aria-hidden />
        Add earnings
      </Btn>
      <EarningsSheet open={add} onOpenChange={setAdd} today={today} />
      {earnings.length ? (
        <List>
          {earnings.map((e) => (
            <EarningsEntryRow key={e.id} e={e} today={today} />
          ))}
        </List>
      ) : (
        <EmptyState>No earnings yet. Add what you earned to see per km and per hour.</EmptyState>
      )}
    </Card>
  );
}

export function ExpensesCard({ expenses, today }: { expenses: ExpenseEntry[]; today: string }) {
  const [add, setAdd] = useState(false);
  return (
    <Card title="Expenses" subtitle="Paid from the jar">
      <Btn variant="primary" className="mb-4 w-full sm:w-auto" onClick={() => setAdd(true)}>
        <Plus aria-hidden />
        Add expense
      </Btn>
      <ExpenseSheet open={add} onOpenChange={setAdd} today={today} />
      {expenses.length ? (
        <List>
          {expenses.map((e) => (
            <ExpenseEntryRow key={e.id} e={e} today={today} />
          ))}
        </List>
      ) : (
        <EmptyState>No expenses yet.</EmptyState>
      )}
    </Card>
  );
}
