"use client";

import { useActionState } from "react";
import { renameRoute } from "./actions";

export function RenameRoute({ id, name }: { id: number; name: string }) {
  const [message, act, pending] = useActionState(renameRoute, "");
  return <form action={act} className="flex flex-wrap items-end gap-2">
    <input type="hidden" name="id" value={id} />
    <label className="grid min-w-0 gap-1 text-sm">Route name<input className="min-h-11 min-w-0 rounded-xl border bg-surface-2 px-3" defaultValue={name.slice(0, 100)} name="name" maxLength={100} required /></label>
    <button type="submit" className="min-h-11 rounded-xl border px-3" disabled={pending}>Save name</button>
    {message && <p role="status" className="w-full">{message}</p>}
  </form>;
}
