"use client";

import { useState } from "react";

import { DatePicker, NumberField, SelectMenu, Sheet } from "@/components/kit";
import { usePrivacy } from "@/lib/motion-pref";
import { EntryForm } from "./entry-context";
import { ReceiptPhotos } from "./receipt-photos";

import { addEarnings, addExpense, updateEarnings, updateExpense } from "../actions";

export const CATEGORIES = [
  { value: "tires", label: "Tires" },
  { value: "washes", label: "Washes" },
  { value: "parking", label: "Parking" },
  { value: "repairs", label: "Repairs" },
  { value: "insurance", label: "Insurance" },
  { value: "other", label: "Other" },
  { value: "winter_tires", label: "Winter tires", group: "Older categories" },
  { value: "accessories", label: "Accessories", group: "Older categories" },
  { value: "tint", label: "Window tint", group: "Older categories" },
  { value: "maintenance", label: "Maintenance", group: "Older categories" },
];

/** Monday-to-Sunday week containing `day`, shifted by `offset` weeks. */
function week(today: string, offset: number) {
  const d = new Date(`${today}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  const monday = new Date(d.getTime() - (dow - offset * 7) * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  return [monday.toISOString().slice(0, 10), sunday.toISOString().slice(0, 10)] as const;
}

export type EarningsEntry = { id: number; start: string; end: string; amount: number; tips?: number; note: string | null };
export type ExpenseEntry = { id: number; day: string; category: string; amount: number; note: string | null };

function EarningsFields({ today, entry, forDay, onDone }: { today: string; entry?: EarningsEntry; forDay?: string; onDone: () => void }) {
  const [range, setRange] = useState<readonly [string, string]>(() => entry ? [entry.start, entry.end] : forDay ? [forDay, forDay] : week(today, -1));
  const quick = [
    { label: "Last week", r: week(today, -1) },
    { label: "This week", r: week(today, 0) },
  ];
  return (
    <EntryForm kind="earnings" start={range[0]} end={range[1]} entryKey={entry?.id} initialAmount={entry?.amount}
      initialNote={entry?.note} save={entry ? updateEarnings : addEarnings} label={entry ? "Save" : "Add earnings"}
      onDone={onDone} onDay={(day) => setRange([day, day])}>
      {entry && <input type="hidden" name="id" value={entry.id} />}
      {!entry && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Quick dates</legend>
          {quick.map((q) => {
            const on = q.r[0] === range[0] && q.r[1] === range[1];
            return (
              <button
                key={q.label}
                type="button"
                aria-pressed={on}
                onClick={() => setRange(q.r)}
                className={`press min-h-11 rounded-full px-4 t-subhead font-medium ${on ? "bg-champagne text-on-accent" : "bg-surface-2 hover:bg-surface-3"}`}
              >
                {q.label}
              </button>
            );
          })}
        </fieldset>
      )}
      <div className="grid grid-cols-2 gap-3">
        <DatePicker label="First day" name="start" value={range[0]} onChange={(d) => setRange([d, range[1]])} />
        <DatePicker label="Last day" name="end" value={range[1]} onChange={(d) => setRange([range[0], d])} />
      </div>
      <NumberField label="Earned" unit="$" name="amount" required defaultValue={entry?.amount} help={entry ? undefined : "Forgot a few weeks? Pick the whole range and enter one total."} />
      <NumberField label="Tips (optional)" unit="$" name="tips" defaultValue={entry?.tips ? entry.tips : ""} help="Tips are kept as their own line, not mixed into the amount above." />
    </EntryForm>
  );
}

/** Add (no `entry`) or edit one earnings entry, in a sheet. */
export function EarningsSheet({ open, onOpenChange, today, entry, forDay }: { open: boolean; onOpenChange: (o: boolean) => void; today: string; entry?: EarningsEntry; forDay?: string }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={entry ? "Edit earnings" : "Add Uber earnings"}>
      {open && <EarningsFields today={today} entry={entry} forDay={forDay} onDone={() => onOpenChange(false)} />}
    </Sheet>
  );
}

function ExpenseFields({ today, entry, onDone }: { today: string; entry?: ExpenseEntry; onDone: () => void }) {
  const [day, setDay] = useState(entry?.day ?? today);
  const [category, setCategory] = useState(entry?.category ?? "tires");
  const privacy = usePrivacy();

  return (
    <div className="flex flex-col gap-4">
      <EntryForm kind="expenses" start={day} entryKey={entry?.id} initialAmount={entry?.amount} initialNote={entry?.note}
        save={entry ? updateExpense : addExpense} label={entry ? "Save" : "Add expense"} onDone={onDone}>
        {entry && <input type="hidden" name="id" value={entry.id} />}
        <DatePicker label="Date" name="day" value={day} onChange={setDay} />
        <div className="flex flex-col gap-1.5">
          <span className="t-subhead text-text-2">What for</span>
          <SelectMenu label="What for" name="category" value={category} onChange={setCategory} options={CATEGORIES} className="w-full" />
        </div>
        <NumberField label="Amount" unit="$" name="amount" required defaultValue={entry?.amount} />
      </EntryForm>
      {entry && !privacy && <ReceiptPhotos expenseId={entry.id} />}
    </div>
  );
}

/** Add (no `entry`) or edit one expense, in a sheet. */
export function ExpenseSheet({ open, onOpenChange, today, entry }: { open: boolean; onOpenChange: (o: boolean) => void; today: string; entry?: ExpenseEntry }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={entry ? "Edit expense" : "Add expense"}>
      {open && <ExpenseFields today={today} entry={entry} onDone={() => onOpenChange(false)} />}
    </Sheet>
  );
}
