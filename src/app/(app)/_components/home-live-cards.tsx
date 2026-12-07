"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import { toast } from "@/lib/toast";

import { Btn, InfoButton, NumberField, ProgressBar, RowMenu, Sheet, Stat } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { EmptyState } from "@/components/kit/states";
import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";
import type { OpenTrip, ServiceRow } from "@/server/home";

import { deleteNote, markServiceDone, saveServiceInterval } from "../home-actions";

const span = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
};

/** Item 17: appears only while the car is driving. Speed, power, km, time and battery used on this trip. */
export function TripCard({ trip: initial }: { trip: OpenTrip }) {
  const { snap } = useLive();
  const v = (k: string) => snap?.values[k]?.value;
  const driving = v("state") === "driving";
  const [trip, setTrip] = useState<OpenTrip>(initial);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!driving) return;
    const t = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(t);
  }, [driving]);
  useEffect(() => {
    if (!driving || trip) return;
    fetch("/api/live/trip", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { trip: OpenTrip }) => setTrip(j.trip))
      .catch(() => { /* Keep the last trip card if the live fetch fails. */ });
  }, [driving, trip]);
  if (!driving) return null;

  const odo = num(v("odometer"));
  const kmSoFar = odo != null && trip ? Math.max(0, odo - trip.startKm) : null;
  const bat = num(v("battery_level"));
  const used = bat != null && trip?.startBattery != null ? Math.max(0, trip.startBattery - bat) : null;
  const speed = num(v("speed"));
  const power = num(v("power"));
  return (
    <Card
      title="On the road"
      info={
        <InfoButton title="Live trip">
          <p>Speed and power come from TeslaMate's live feed. Km so far is the odometer now minus the odometer at the start of the drive. Battery used is the charge at the start minus the charge now.</p>
        </InfoButton>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Speed" value={speed == null ? "–" : String(Math.round(speed))} unit="km/h" />
        <Stat label="Power" value={power == null ? "–" : String(Math.round(power))} unit="kW" />
        <Stat label="Km so far" value={kmSoFar == null ? "–" : kmSoFar.toFixed(1)} unit="km" />
        <Stat label="Time so far" value={trip ? span(now - new Date(trip.startedAt).getTime()) : "–"} />
        <Stat label="Battery used" value={used == null ? "–" : String(used)} unit="%" />
      </div>
    </Card>
  );
}

/** Item 25: five service items, each with an interval, a progress bar and a "done today" button. */
export function ServiceCard({ rows }: { rows: ServiceRow[] }) {
  const [edit, setEdit] = useState<ServiceRow | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card
      title="Next service due"
      info={
        <InfoButton title="Next service due">
          <p>Each item counts km since you last did it, or months, whichever is used up first. Press "Done today" when you do it, and the count starts again. Tap a name to change how often it is due.</p>
          <p>The starting intervals are only a guide. Follow the Tesla manual for yours.</p>
        </InfoButton>
      }
    >
      <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {rows.map((r) => (
          <li key={r.id}>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setEdit(r)} className="press -my-1 min-h-11 min-w-0 flex-1 rounded-[10px] text-left">
                <span className="t-body block">{r.label}</span>
                <span className="t-footnote block truncate text-text-2">{r.dueText}</span>
              </button>
              <Btn
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const res = await markServiceDone(r.id);
                    if (res.ok) toast.success("Saved");
                    else toast.error(res.message);
                  })
                }
              >
                Done today
              </Btn>
            </div>
            <ProgressBar className="mt-1" value={r.used} tone={r.used >= 1 ? "bad" : r.used >= 0.8 ? "warn" : "accent"} label={`${r.label}: ${Math.round(r.used * 100)}% of the interval used`} />
          </li>
        ))}
      </ul>
      <Sheet open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit ? `${edit.label}: how often` : ""}>
        {edit && <IntervalForm row={edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </Card>
  );
}

function IntervalForm({ row, onDone }: { row: ServiceRow; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveServiceInterval, null);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Saved");
      onDone();
    }
  }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={row.id} />
      <p className="t-footnote text-text-2">Fill in km, months, or both. It is due when the first one runs out.</p>
      <NumberField label="Every" unit="km" name="every_km" defaultValue={row.everyKm ?? ""} placeholder="Not by km" />
      <NumberField label="Or every" unit="months" name="every_months" defaultValue={row.everyMonths ?? ""} placeholder="Not by months" />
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

/** The last few quick notes. */
export function NotesCard({ notes }: { notes: { id: number; body: string; when: string }[] }) {
  const [, start] = useTransition();
  return (
    <Card title="Notes" subtitle="From quick add">
      {notes.length === 0 ? (
        <EmptyState>No notes yet. Use the + button to add one.</EmptyState>
      ) : (
        <ul className="flex flex-col">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start gap-1 border-b border-separator py-2 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="t-body whitespace-pre-wrap">{n.body}</p>
                <p className="t-footnote text-text-3">{n.when}</p>
              </div>
              <RowMenu
                label="this note"
                onDelete={() =>
                  start(async () => {
                    const r = await deleteNote(n.id);
                    if (r.ok) toast.success("Removed");
                    else toast.error(r.message);
                  })
                }
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

