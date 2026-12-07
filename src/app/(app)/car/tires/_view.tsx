"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { CircleDot, Plus } from "lucide-react";

import { Btn, Card, DatePicker, EmptyState, NumberField, SelectMenu, Sheet, TextField } from "@/components/kit";
import { toast } from "@/lib/toast";
import type { TireView } from "@/server/ownership";

import { addTireEvent, addTireSet, deleteTireEvent, deleteTireSet } from "../ownership-actions";

const SEASONS = [
  { value: "winter", label: "Winter" },
  { value: "summer", label: "Summer" },
  { value: "all", label: "All-season" },
];
const EVENTS = [
  { value: "on", label: "Put on the car" },
  { value: "off", label: "Taken off the car" },
  { value: "tread", label: "Tread depth reading" },
];
const WORDS: Record<string, string> = { on: "Put on", off: "Taken off", tread: "Tread" };

export function TiresView({ sets, today }: { sets: TireView[]; today: string }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  const [addSet, setAddSet] = useState(false);
  const [event, setEvent] = useState<TireView | null>(null);
  const done = (r: { ok: boolean; message: string }) => {
    if (r.ok) {
      toast.success(r.message);
      router.refresh();
    } else toast.error(r.message);
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" onClick={() => setAddSet(true)}>
          <Plus aria-hidden /> Add a tire set
        </Btn>
      </div>
      {sets.length === 0 ? (
        <EmptyState icon={CircleDot}>No tire sets yet. Add the set that is on the car now, then log each swap.</EmptyState>
      ) : (
        <div className="grid gap-3">
          {sets.map((s) => (
            <Card key={s.id} title={s.name} subtitle={`${SEASONS.find((x) => x.value === s.season)?.label ?? s.season}${s.mounted ? " · on the car now" : ""}`}>
              <dl className="t-subhead grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                <div><dt className="text-text-3">Km on this set</dt><dd>{s.km == null ? "Add an odometer at each swap" : `${s.km.toLocaleString("en-CA")} km`}</dd></div>
                <div><dt className="text-text-3">Efficiency</dt><dd>{s.whKm == null ? `Needs 5 drives (has ${s.drives})` : `${Math.round(s.whKm)} Wh/km`}</dd></div>
                <div><dt className="text-text-3">Tread</dt><dd>{s.tread ? `${s.tread.mm} mm (${s.tread.on})` : "No reading yet"}</dd></div>
                <div><dt className="text-text-3">Drives counted</dt><dd>{s.drives}</dd></div>
              </dl>
              {s.events.length > 0 && (
                <ul className="t-subhead mt-3 grid gap-1 border-t border-separator pt-3">
                  {s.events.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-2">
                      <span>
                        {e.on_date} · {WORDS[e.kind]}
                        {e.tread_mm != null ? ` ${e.tread_mm} mm` : ""}
                        {e.odometer != null ? ` · ${Math.round(e.odometer).toLocaleString("en-CA")} km` : ""}
                        {e.note ? ` · ${e.note}` : ""}
                      </span>
                      <button type="button" aria-label={`Remove entry from ${e.on_date}`} disabled={pending} onClick={() => run(async () => done(await deleteTireEvent(e.id)))} className="press min-h-11 shrink-0 px-2 text-text-3">
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn onClick={() => setEvent(s)}>Log a swap or reading</Btn>
                <Btn variant="destructive" disabled={pending} onClick={() => { if (confirm(`Remove ${s.name}?`)) run(async () => done(await deleteTireSet(s.id))); }}>Remove set</Btn>
              </div>
            </Card>
          ))}
        </div>
      )}
      <SetSheet open={addSet} onOpenChange={setAddSet} onDone={done} />
      <EventSheet set={event} onOpenChange={(o) => !o && setEvent(null)} today={today} onDone={(r) => { done(r); if (r.ok) setEvent(null); }} />
    </>
  );
}

function SetSheet({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: (r: { ok: boolean; message: string }) => void }) {
  const [name, setName] = useState("");
  const [season, setSeason] = useState("winter");
  const [pending, run] = useTransition();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Add a tire set">
      <div className="flex flex-col gap-4">
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Winter set, 2026" />
        <SelectMenu label="Season" value={season} onChange={setSeason} options={SEASONS} className="w-full" />
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Btn>
          <Btn variant="primary" className="flex-1" disabled={pending} onClick={() => run(async () => { const r = await addTireSet(name, season); onDone(r); if (r.ok) { setName(""); onOpenChange(false); } })}>Add</Btn>
        </div>
      </div>
    </Sheet>
  );
}

function EventSheet({ set, onOpenChange, today, onDone }: { set: TireView | null; onOpenChange: (o: boolean) => void; today: string; onDone: (r: { ok: boolean; message: string }) => void }) {
  const [kind, setKind] = useState("on");
  const [day, setDay] = useState(today);
  const [odo, setOdo] = useState("");
  const [mm, setMm] = useState("");
  const [note, setNote] = useState("");
  const [pending, run] = useTransition();
  return (
    <Sheet open={!!set} onOpenChange={onOpenChange} title={set ? `Log for ${set.name}` : "Log"}>
      {set && (
        <div className="flex flex-col gap-4">
          <SelectMenu label="What happened" value={kind} onChange={setKind} options={EVENTS} className="w-full" />
          <DatePicker label="Date" value={day} onChange={setDay} />
          <NumberField label="Odometer (optional)" unit="km" value={odo} onChange={(e) => setOdo(e.target.value)} help="Needed for km on the set." />
          {kind === "tread" && <NumberField label="Tread depth" unit="mm" value={mm} onChange={(e) => setMm(e.target.value)} />}
          <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          <div className="flex gap-2">
            <Btn className="flex-1" onClick={() => onOpenChange(false)}>Cancel</Btn>
            <Btn variant="primary" className="flex-1" disabled={pending} onClick={() => run(async () => { const r = await addTireEvent(set.id, kind, day, odo, mm, note); onDone(r); if (r.ok) { setOdo(""); setMm(""); setNote(""); } })}>Save</Btn>
          </div>
        </div>
      )}
    </Sheet>
  );
}
