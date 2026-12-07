"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import { Plus } from "lucide-react";
import { toast } from "@/lib/toast";

import { Btn, DatePicker, EmptyState, InfoButton, List, NumberField, ProgressBar, Row, RowMenu, SelectMenu, Sheet, TextField } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { money } from "@/lib/format";

import { deleteRenewal, saveBudget, saveRenewal } from "../extra-actions";
import { CATEGORIES } from "./entry-sheets";

type R = { id: number; label: string; due_on: string; amount: number | null; left: number };

/** Item 56: insurance, plate and licence renewals. Within 30 days they also show under Needs attention on Home. */
export function RenewalsCard({ rows, today }: { rows: R[]; today: string }) {
  const [edit, setEdit] = useState<R | "new" | null>(null);
  const [, start] = useTransition();
  return (
    <Card
      title="Renewals"
      subtitle="Insurance, plate and licence"
      info={
        <InfoButton title="Renewals">
          <p>Add each renewal with its date and amount. Thirty days before the date it appears under Needs attention on Home.</p>
        </InfoButton>
      }
      footer={
        <Btn onClick={() => setEdit("new")}>
          <Plus aria-hidden />
          Add a renewal
        </Btn>
      }
    >
      {rows.length === 0 ? (
        <EmptyState>No renewals yet.</EmptyState>
      ) : (
        <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
          {rows.map((r) => (
            <Row
              key={r.id}
              label={r.label}
              sub={`${r.due_on}${r.amount != null ? ` · ${money(r.amount, true)}` : ""}`}
              value={<span className={`t-subhead ${r.left <= 30 ? "text-warn" : "text-text-2"}`}>{r.left < 0 ? `${-r.left} days late` : r.left === 0 ? "today" : `in ${r.left} days`}</span>}
              right={
                <RowMenu
                  label={`renewal ${r.label}`}
                  onEdit={() => setEdit(r)}
                  onDelete={() =>
                    start(async () => {
                      const res = await deleteRenewal(r.id);
                      if (res.ok) toast.success("Removed");
                      else toast.error(res.message);
                    })
                  }
                />
              }
              className="pr-1"
            />
          ))}
        </List>
      )}
      <Sheet open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} title={edit === "new" ? "New renewal" : "Edit renewal"}>
        {edit && <RenewalForm row={edit === "new" ? null : edit} today={today} onDone={() => setEdit(null)} />}
      </Sheet>
    </Card>
  );
}

function RenewalForm({ row, today, onDone }: { row: R | null; today: string; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveRenewal, null);
  const [due, setDue] = useState(row?.due_on ?? today);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4">
      {row && <input type="hidden" name="id" value={row.id} />}
      <TextField label="What" name="label" defaultValue={row?.label ?? ""} placeholder="Insurance, plates, licence" required />
      <DatePicker label="Due on" name="due_on" value={due} onChange={setDue} />
      <NumberField label="Amount (optional)" unit="$" name="amount" defaultValue={row?.amount ?? ""} />
      {state && !state.ok && (
        <p role="alert" className="t-footnote text-bad">
          {state.message}
        </p>
      )}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          Save
        </Btn>
      </div>
    </form>
  );
}

type B = { category: string; monthly_cap: number; spent: number };

/** Item 63: a monthly cap per category. The bar turns amber at 80% and rose at 100%. */
export function BudgetsCard({ rows }: { rows: B[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const label = (c: string) => CATEGORIES.find((x) => x.value === c)?.label ?? c;
  return (
    <Card
      title="Budgets"
      subtitle="This month against each cap"
      info={
        <InfoButton title="Budget limits">
          <p>Set a monthly cap for a category. The bar fills as you spend this month, turns amber at 80% and rose at 100%. Set a cap of 0 to remove it.</p>
        </InfoButton>
      }
      footer={
        <Btn onClick={() => setOpen("")}>
          <Plus aria-hidden />
          Set a budget
        </Btn>
      }
    >
      {rows.length === 0 ? (
        <EmptyState>No budgets yet.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((b) => {
            const used = b.spent / b.monthly_cap;
            return (
              <li key={b.category}>
                <button type="button" onClick={() => setOpen(b.category)} className="press flex min-h-11 w-full items-center justify-between gap-3 rounded-[10px] text-left">
                  <span className="t-body">{label(b.category)}</span>
                  <span className="t-subhead tabular-nums text-text-2">
                    {money(b.spent, false)} of {money(b.monthly_cap, false)}
                  </span>
                </button>
                <ProgressBar value={Math.min(1, used)} tone={used >= 1 ? "bad" : used >= 0.8 ? "warn" : "accent"} label={`${label(b.category)}: ${Math.round(used * 100)}% of the monthly cap`} />
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)} title="Monthly budget">
        {open !== null && <BudgetForm category={open} cap={rows.find((r) => r.category === open)?.monthly_cap ?? null} onDone={() => setOpen(null)} />}
      </Sheet>
    </Card>
  );
}

function BudgetForm({ category, cap, onDone }: { category: string; cap: number | null; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveBudget, null);
  const [cat, setCat] = useState(category || "tires");
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="t-subhead text-text-2">Category</span>
        <SelectMenu label="Category" name="category" value={cat} onChange={setCat} options={CATEGORIES} className="w-full" />
      </div>
      <NumberField label="Monthly cap" unit="$" name="monthly_cap" defaultValue={cap ?? ""} help="0 removes the budget." />
      {state && !state.ok && (
        <p role="alert" className="t-footnote text-bad">
          {state.message}
        </p>
      )}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          Save
        </Btn>
      </div>
    </form>
  );
}
