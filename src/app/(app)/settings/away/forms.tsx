"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn, TextField } from "@/components/kit";
import { toast } from "@/lib/toast";

import { addAway, removeAway } from "./actions";

const dateBox = "min-h-11 w-full rounded-lg bg-surface-2 px-3";

export function AddAwayForm() {
  const router = useRouter();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [pending, run] = useTransition();
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          const result = await addAway(from, to || from, note);
          if (result.ok) { toast.success(result.message); setFrom(""); setTo(""); setNote(""); } else toast.error(result.message);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">First day away<input type="date" className={dateBox} value={from} onChange={(event) => setFrom(event.target.value)} required /></label>
        <label className="grid gap-1 text-sm">Last day away<input type="date" className={dateBox} value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
      </div>
      <TextField label="Note (optional)" placeholder="Holiday, body shop" maxLength={60} value={note} onChange={(event) => setNote(event.target.value)} />
      <div><Btn type="submit" variant="primary" disabled={pending || !from}>Mark as away</Btn></div>
    </form>
  );
}

export function RemoveAway({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  return (
    <Btn disabled={pending} aria-label={`Remove away dates ${label}`} onClick={() => run(async () => {
      const result = await removeAway(id);
      if (result.ok) toast.success(result.message); else toast.error(result.message);
      router.refresh();
    })}>Remove</Btn>
  );
}
