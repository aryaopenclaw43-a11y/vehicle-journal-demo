"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn, TextField } from "@/components/kit";
import { promptText } from "@/lib/named-places";
import { toast } from "@/lib/toast";

import { dismissPlacePrompt, nameThisPlace, removeNamedPlace } from "./actions";

/** One spot the car keeps arriving at: a name box, Save, and "Not now" (never asked again). */
export function PromptForm({ cell, stops, last }: { cell: string; stops: number; last: string | null }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [pending, run] = useTransition();
  const act = (task: () => Promise<{ ok: boolean; message: string }>) => run(async () => {
    const result = await task();
    if (result.ok) toast.success(result.message); else toast.error(result.message);
    router.refresh();
  });
  return (
    <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); act(() => nameThisPlace(cell, name)); }}>
      <p className="t-body">{promptText(stops)}</p>
      {last && <p className="t-footnote text-text-2">Last stop: {last}</p>}
      <TextField label="Name for this place" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Btn type="submit" variant="primary" disabled={pending || !name.trim()}>Save name</Btn>
        <Btn type="button" disabled={pending} onClick={() => act(() => dismissPlacePrompt(cell))}>Not now, don't ask again</Btn>
      </div>
    </form>
  );
}

export function RemoveName({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  return (
    <Btn disabled={pending} aria-label={`Remove the name ${name}`} onClick={() => run(async () => {
      const result = await removeNamedPlace(id);
      if (result.ok) toast.success(result.message); else toast.error(result.message);
      router.refresh();
    })}>Remove name</Btn>
  );
}
