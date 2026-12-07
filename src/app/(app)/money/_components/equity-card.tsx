"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn, Card, DatePicker, InfoButton, NumberField, Sheet, TextField } from "@/components/kit";
import type { EquityView } from "@/lib/equity";
import { useHideAmounts, usePrivacy } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import type { CarValue } from "@/server/money-depth";

import { addCarValue, deleteCarValue } from "../depth-actions";
import { Cash } from "./cash";

const mon = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });

function Lines({ v }: { v: EquityView }) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const w = 320;
  const h = 110;
  const all = v.series.flatMap((s) => [s.owed, s.value ?? 0]);
  const hi = Math.max(...all, 1);
  const lo = Math.min(...all, 0);
  const x = (i: number) => (v.series.length < 2 ? 4 : (i / (v.series.length - 1)) * (w - 8) + 4);
  const y = (n: number) => h - 6 - ((n - lo) / (hi - lo || 1)) * (h - 12);
  const line = (key: "value" | "owed") => v.series.map((s, i) => `${x(i)},${y(key === "value" ? (s.value ?? 0) : s.owed)}`).join(" ");
  if (hide || privacy || v.series.length < 2) return null;
  return (
    <figure className="m-0 mt-3">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Car value against loan balance over time" className="h-28 w-full" preserveAspectRatio="none">
        <polyline vectorEffect="non-scaling-stroke" fill="none" stroke="var(--champagne)" strokeWidth="2" points={line("value")} />
        <polyline vectorEffect="non-scaling-stroke" fill="none" stroke="var(--info)" strokeWidth="2" strokeDasharray="5 3" points={line("owed")} />
      </svg>
      <figcaption className="t-footnote mt-1 flex gap-4 text-text-2">
        <span>— Car value (your entries)</span>
        <span>- - Still owed</span>
      </figcaption>
    </figure>
  );
}

/** The equity line: what the car is worth (typed in by you) against what is owed. No look-up service. */
export function EquityCard({ view, values, today }: { view: EquityView | null; values: CarValue[]; today: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const [pending, run] = useTransition();
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const info = (
    <InfoButton title="Equity line">
      <p>Equity is what the car is worth minus what you still owe. The worth comes only from values you type in (a dealer offer, an online estimate you looked up yourself), joined by straight lines; nothing is looked up for you. What you owe comes from the regular loan schedule.</p>
      <p>The projection counts months at the current plan (including its lump sums) and holds your last value flat, which is an assumption. If the last value is over 90 days old, update it.</p>
    </InfoButton>
  );
  return (
    <Card title="Equity line" subtitle="An estimate from your own values" info={info}>
      {!view ? (
        <p className="t-subhead text-text-2">Enter what the car is worth now. The line will show when you owe less than it is worth.</p>
      ) : (
        <>
          <p className="t-headline">
            Worth <Cash v={view.now.value} cents={false} /> on {view.now.date}, owed <Cash v={view.now.owed} cents={false} />:{" "}
            {view.now.equity >= 0 ? <>equity of <Cash v={view.now.equity} cents={false} /></> : <><Cash v={-view.now.equity} cents={false} /> still to go</>}.
          </p>
          <p className="t-subhead mt-1 text-text-2">
            {view.since
              ? `You have owed less than the car is worth since ${mon(view.since)}.`
              : view.never
                ? "At the current plan the balance does not fall below that value within 50 years, if the value stays the same."
                : `About ${view.monthsAway} ${view.monthsAway === 1 ? "month" : "months"} until you owe less than it is worth, at the current plan, if the value stays the same.`}
          </p>
          {view.stale && <p className="t-subhead mt-1 text-warn">The last value is from {view.now.date}, over 90 days ago.</p>}
          <Lines v={view} />
        </>
      )}
      <div className="mt-3 flex gap-2">
        <Btn onClick={() => setOpen(true)}>{view ? "Update value" : "Add a value"}</Btn>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title="Car value">
        <div className="flex flex-col gap-4">
          <DatePicker label="Date of the value" value={date} onChange={setDate} />
          <NumberField label="Worth" unit="$" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Where the number came from" />
          <div className="flex gap-2">
            <Btn className="flex-1" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn variant="primary" className="flex-1" disabled={pending} onClick={() => run(async () => { const r = await addCarValue(date, amount, note); if (r.ok) { toast.success(r.message); setAmount(""); setNote(""); setOpen(false); router.refresh(); } else toast.error(r.message); })}>Save</Btn>
          </div>
          {values.length > 0 && (
            <ul className="t-subhead grid gap-1 border-t border-separator pt-3">
              {[...values].reverse().map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2">
                  <span>{v.on_date} · <Cash v={v.value} cents={false} />{v.note ? ` · ${v.note}` : ""}</span>
                  <button type="button" aria-label={`Remove the value from ${v.on_date}`} disabled={pending} onClick={() => run(async () => { const r = await deleteCarValue(v.id); if (r.ok) router.refresh(); else toast.error(r.message); })} className="press min-h-11 px-2 text-text-3">Remove</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
    </Card>
  );
}
