"use client";

import { useEffect, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn, Card, InfoButton, NumberField, Sheet, TextField } from "@/components/kit";
import { orderEnvelopes } from "@/lib/envelope-order";
import { pour } from "@/lib/equity";
import { toast } from "@/lib/toast";
import type { Envelope } from "@/server/money-depth";

import { addEnvelope, deleteEnvelope } from "../depth-actions";
import { Cash } from "./cash";

const ORDER_KEY = "journal.envelopeOrder";

/**
 * Jar envelopes: the jar's existing balance poured into up to six named envelopes in your order, as small filling
 * glasses. It is only a way of looking at the same balance; the jar's figure and its maths do not change.
 */
export function Envelopes({ jar, envelopes }: { jar: number; envelopes: Envelope[] }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [order, setOrder] = useState<number[]>([]);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(ORDER_KEY) ?? "[]");
      if (Array.isArray(saved)) setOrder(saved.filter((id): id is number => typeof id === "number" && Number.isSafeInteger(id)));
    } catch { /* An unavailable preference leaves the original order in place. */ }
  }, []);
  const ordered = orderEnvelopes(envelopes, order);
  const poured = pour(jar, ordered.map((e) => e.target));
  const move = (at: number, by: -1 | 1) => {
    const next = at + by;
    if (next < 0 || next >= ordered.length) return;
    const ids = ordered.map(({ id }) => id);
    [ids[at], ids[next]] = [ids[next], ids[at]];
    setOrder(ids);
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(ids)); } catch { /* Keep the order until this page is left. */ }
  };
  return (
    <Card title="Envelopes" subtitle="The jar, poured in order" info={
      <InfoButton title="Jar envelopes">
        <p>Name up to six things you are saving the jar for, each with a target. The jar balance (<Cash v={jar} cents={false} /> today) fills them in the displayed order. The order is saved in this browser and does not move any money.</p>
      </InfoButton>
    }>
      {envelopes.length === 0 ? (
        <p className="t-subhead text-text-2">No envelopes yet. Add a target, such as winter tires, and watch the jar fill it.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ordered.map((e, i) => {
            const p = poured[i];
            const pct = Math.round((p.held / e.target) * 100);
            return (
              <li key={e.id} className="grid justify-items-center gap-1 text-center">
                <span role="img" aria-label={`${e.name}: ${pct} percent full`} className="relative h-16 w-11 overflow-hidden rounded-b-[14px] rounded-t-[4px] border-2 border-text-3">
                  <span className="absolute inset-x-0 bottom-0 bg-champagne/80" style={{ height: `${pct}%` }} />
                </span>
                <span className="t-subhead font-medium">{e.name}</span>
                <span className="t-footnote text-text-2"><Cash v={p.held} cents={false} /> of <Cash v={e.target} cents={false} />{p.full ? " · full" : ""}</span>
                {ordered.length > 1 && <div className="flex gap-1">
                  <button type="button" aria-label={`Move ${e.name} earlier`} disabled={i === 0} onClick={() => move(i, -1)} className="min-h-11 min-w-11 rounded-lg border disabled:opacity-40">↑</button>
                  <button type="button" aria-label={`Move ${e.name} later`} disabled={i === ordered.length - 1} onClick={() => move(i, 1)} className="min-h-11 min-w-11 rounded-lg border disabled:opacity-40">↓</button>
                </div>}
                <button type="button" aria-label={`Remove ${e.name}`} disabled={pending} onClick={() => run(async () => { const r = await deleteEnvelope(e.id); if (r.ok) router.refresh(); else toast.error(r.message); })} className="press min-h-11 px-2 t-footnote text-text-3">Remove</button>
              </li>
            );
          })}
        </ul>
      )}
      {envelopes.length < 6 && <div className="mt-3"><Btn onClick={() => setOpen(true)}>Add an envelope</Btn></div>}
      <Sheet open={open} onOpenChange={setOpen} title="New envelope">
        <div className="flex flex-col gap-4">
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="For example: Winter tires" />
          <NumberField label="Target" unit="$" value={target} onChange={(e) => setTarget(e.target.value)} />
          <div className="flex gap-2">
            <Btn className="flex-1" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn variant="primary" className="flex-1" disabled={pending} onClick={() => run(async () => { const r = await addEnvelope(name, target); if (r.ok) { toast.success(r.message); setName(""); setTarget(""); setOpen(false); router.refresh(); } else toast.error(r.message); })}>Save</Btn>
          </div>
        </div>
      </Sheet>
    </Card>
  );
}
