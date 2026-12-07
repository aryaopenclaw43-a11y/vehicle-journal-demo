"use client";

import { useActionState } from "react";
import { PlainDateField } from "@/components/kit/plain-date-field";
import type { Era } from "@/lib/eras";
import { saveEra } from "./actions";

const field = "min-h-11 w-full min-w-0 rounded-xl border bg-surface-1 px-3";
export function EraForm({ era, today }: { era?: Era; today: string }) {
  const [result, action, pending] = useActionState(saveEra, "");
  return <form action={action} className="grid min-w-0 gap-2">
    {era && <input type="hidden" name="id" value={era.id} />}
    <label className="grid min-w-0 gap-1">Name<input required maxLength={100} name="name" className={field} defaultValue={era?.name} /></label>
    <div className="grid gap-2 sm:grid-cols-2">
      <PlainDateField label="Start date" name="day" today={today} defaultValue={era?.day ?? today} required className={field} />
      <label className="grid min-w-0 gap-1">Colour<select name="color" className={field} defaultValue={era?.color ?? 0}>
        {["Gold", "Blue", "Green", "Amber", "Violet"].map((name, i) => <option key={name} value={i}>{name}</option>)}
      </select></label>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="submit" className="min-h-11 rounded-xl border px-3" disabled={pending}>{era ? "Save era" : "Add era"}</button>
      {era && <button type="submit" className="min-h-11 rounded-xl border px-3" disabled={pending} name="intent" value="remove">Remove era</button>}
    </div>
    {result && <p role="status">{result}</p>}
  </form>;
}
