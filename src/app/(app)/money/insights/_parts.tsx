"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Plus } from "lucide-react";
import { toast } from "@/lib/toast";

import { Btn, DatePicker, InfoButton, NumberField, RowMenu, Segmented, Sheet } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { money } from "@/lib/format";

import { deleteValue, saveValue } from "../extra-actions";

export function RangeTabs({ value }: { value: string }) {
  const router = useRouter();
  return (
    <Segmented
      label="Period"
      value={value}
      onChange={(v) => router.push(`/money/insights?r=${v}`, { scroll: false })}
      options={[
        { value: "3m", label: "3 months" },
        { value: "6m", label: "6 months" },
        { value: "year", label: "Year" },
        { value: "all", label: "All" },
      ]}
    />
  );
}

type V = { id: number; on_date: string; value: number; owed: number; net: number };

/** Item 61: resale value typed by hand, with the value minus the loan balance on that day. No outside price service. */
export function ValueSection({ values, owed, today }: { values: V[]; owed: number; today: string }) {
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  return (
    <Card
      title="Resale value"
      subtitle="Typed by hand, never looked up"
      info={
        <InfoButton title="Resale value">
          <p>Type what you think the car is worth, with the date. The app subtracts what you still owed on the loan that day, so you can see whether the car is worth more or less than the loan. No price service is used.</p>
        </InfoButton>
      }
      footer={
        <Btn onClick={() => setOpen(true)}>
          <Plus aria-hidden />
          Add an estimate
        </Btn>
      }
    >
      {values.length === 0 ? (
        <p className="t-subhead text-text-2">No estimates yet. You still owe {money(owed, false)}.</p>
      ) : (
        <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
          {values.map((v) => (
            <Row
              key={v.id}
              label={`${money(v.value, false)} · ${v.on_date}`}
              sub={`Owed then ${money(v.owed, false)}`}
              value={<span className={`t-headline ${v.net < 0 ? "text-bad" : "text-good"}`}>{v.net < 0 ? "−" : ""}{money(Math.abs(v.net), false)}</span>}
              right={
                <RowMenu
                  label={`the estimate from ${v.on_date}`}
                  onDelete={() =>
                    start(async () => {
                      const r = await deleteValue(v.id);
                      if (r.ok) toast.success("Removed");
                      else toast.error(r.message);
                    })
                  }
                />
              }
              className="pr-1"
            />
          ))}
        </List>
      )}
      <Sheet open={open} onOpenChange={setOpen} title="Add a resale estimate">
        {open && <ValueForm today={today} onDone={() => setOpen(false)} />}
      </Sheet>
    </Card>
  );
}

function ValueForm({ today, onDone }: { today: string; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveValue, null);
  const [on, setOn] = useState(today);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4">
      <DatePicker label="Date of the estimate" name="on_date" value={on} onChange={setOn} />
      <NumberField label="What the car is worth" unit="$" name="value" required />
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
