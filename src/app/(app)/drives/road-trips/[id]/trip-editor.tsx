"use client";

import { useActionState, useId } from "react";

import { Btn } from "@/components/kit";
import { useDiscreet } from "@/lib/motion-pref";
import { editRoadTrip } from "./actions";

type Choice = { id: number; label: string };
type Operation = "rename" | "split" | "merge";

function EditForm({ id, revision, operation, label, name, choices }: {
  id: number;
  revision: number;
  operation: Operation;
  label: string;
  name?: string;
  choices?: Choice[];
}) {
  const [message, action, pending] = useActionState(editRoadTrip, "");
  const field = useId();
  return <form action={action} className="grid gap-2">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={revision} />
    <input type="hidden" name="operation" value={operation} />
    <label htmlFor={field} className="grid gap-1">
      {label}
      {choices ? <select id={field} name="at" required defaultValue="" className="min-h-11 rounded-xl border bg-surface-2 px-3">
        <option value="" disabled>Choose…</option>
        {choices.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select> : <input id={field} name="name" required maxLength={100} defaultValue={name} className="min-h-11 rounded-xl border bg-surface-2 px-3" />}
    </label>
    <Btn disabled={pending} type="submit" className="justify-self-start">
      {pending ? "Saving…" : operation === "rename" ? "Save name" : operation === "split" ? "Split trip" : "Merge trips"}
    </Btn>
    {message ? <p role="status" className="text-sm text-text-2">{message}</p> : null}
  </form>;
}

export function TripEditor({ id, revision, name, splits, neighbors }: {
  id: number;
  revision: number;
  name?: string;
  splits: Choice[];
  neighbors: Choice[];
}) {
  const discreet = useDiscreet();
  if (discreet) return null;
  return <details className="rounded-xl border px-4 print:hidden" data-private>
    <summary className="min-h-11 cursor-pointer py-2 font-medium">Edit trip</summary>
    <div className="grid gap-4 pb-4">
      <EditForm id={id} revision={revision} operation="rename" label="Trip name" name={name} />
      {splits.length ? <EditForm id={id} revision={revision} operation="split" label="Start the second trip with" choices={splits} /> : null}
      {neighbors.length ? <EditForm id={id} revision={revision} operation="merge" label="Merge with a neighboring trip" choices={neighbors} /> : null}
    </div>
  </details>;
}
