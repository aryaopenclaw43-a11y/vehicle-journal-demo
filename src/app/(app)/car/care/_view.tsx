"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Plus, SprayCan } from "lucide-react";

import { Btn, Card, DatePicker, EmptyState, NumberField, SelectMenu, Sheet, TextField } from "@/components/kit";
import { CARE_KINDS } from "@/lib/care";
import { toast } from "@/lib/toast";
import type { CareRow } from "@/server/care";

import { addCare, deleteCare } from "./actions";

const LABEL = Object.fromEntries(CARE_KINDS.map((k) => [k.value, k.label]));

export function CareView({ rows, today, wash }: { rows: CareRow[]; today: string; wash: { last: string | null; daysSince: number | null; drivingDays: number } | null }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("wash");
  const [date, setDate] = useState(today);
  const [cost, setCost] = useState("");
  const [note, setNote] = useState("");
  const [ledger, setLedger] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Btn variant="primary" onClick={() => setOpen(true)}>
          <Plus aria-hidden /> Log a job
        </Btn>
        {wash && (
          <p className="t-footnote text-text-2">
            {wash.last ? `Last wash ${wash.daysSince} ${wash.daysSince === 1 ? "day" : "days"} ago · ${wash.drivingDays} driving ${wash.drivingDays === 1 ? "day" : "days"} since` : `No wash logged yet · ${wash.drivingDays} driving days recorded`}
          </p>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={SprayCan}>Nothing logged yet. Log the next wash, wiper change or tire rotation here.</EmptyState>
      ) : (
        <Card>
          <ul className="grid gap-2 t-subhead">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{LABEL[r.kind] ?? r.kind}</span> · {r.done_on}
                  {r.cost != null ? ` · $${r.cost.toFixed(2)}` : ""}
                  {r.expense_id != null ? " · in the Ledger" : ""}
                  {r.note ? <span className="block text-text-2">{r.note}</span> : null}
                </span>
                <button type="button" aria-label={`Remove ${LABEL[r.kind]} from ${r.done_on}`} disabled={pending} onClick={() => run(async () => { const x = await deleteCare(r.id); if (x.ok) { toast.success(x.message); router.refresh(); } else toast.error(x.message); })} className="press min-h-11 shrink-0 px-2 text-text-3">Remove</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Sheet open={open} onOpenChange={setOpen} title="Log a job">
        <div className="flex flex-col gap-4">
          <SelectMenu label="What" value={kind} onChange={setKind} options={CARE_KINDS.map((k) => ({ value: k.value, label: k.label }))} className="w-full" />
          <DatePicker label="Date" value={date} onChange={setDate} />
          <NumberField label="Cost (optional)" unit="$" value={cost} onChange={(e) => setCost(e.target.value)} />
          <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <label className="flex min-h-11 items-center gap-3 t-subhead">
            <input type="checkbox" checked={ledger} onChange={(e) => setLedger(e.target.checked)} className="size-5" />
            Also add the cost to the Ledger as an expense
          </label>
          <div className="flex gap-2">
            <Btn className="flex-1" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn variant="primary" className="flex-1" disabled={pending} onClick={() => run(async () => { const x = await addCare(kind, date, cost, note, ledger); if (x.ok) { toast.success(x.message); setCost(""); setNote(""); setLedger(false); setOpen(false); router.refresh(); } else toast.error(x.message); })}>Save</Btn>
          </div>
        </div>
      </Sheet>
    </>
  );
}
