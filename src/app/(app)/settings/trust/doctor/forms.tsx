"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn, TextField } from "@/components/kit";
import { toast } from "@/lib/toast";

import { undoEntryReceipt } from "../../../undo-actions";
import { nameDrivePlaces, removeDriveFix } from "./actions";

type Drive = { id: number; when: string; km: number; needsStart: boolean; needsEnd: boolean; suggestStart: string | null; suggestEnd: string | null };

/** Confirms a name for the missing start and/or end of one drive. Nothing is saved until Save is pressed. */
export function NameForm({ drive }: { drive: Drive }) {
  const router = useRouter();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [pending, run] = useTransition();
  const save = () => run(async () => {
    const result = await nameDrivePlaces(drive.id, start, end);
    if (!result.ok) { toast.error(result.message); return; }
    const undoId = result.undoId;
    toast(result.message, { duration: 10000, action: undoId ? { label: "Undo", onClick: async () => {
      const undone = await undoEntryReceipt(undoId);
      if (undone.ok) toast.success(undone.message); else toast.error(undone.message);
      router.refresh();
    } } : undefined });
    router.refresh();
  });
  return (
    <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); save(); }}>
      <p className="t-subhead">{drive.when} · {drive.km.toFixed(1)} km</p>
      {drive.needsStart && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[12rem] flex-1"><TextField label="Where it started" maxLength={80} value={start} onChange={(event) => setStart(event.target.value)} /></div>
          {drive.suggestStart && <Btn type="button" onClick={() => setStart(drive.suggestStart ?? "")}>Use “{drive.suggestStart}”</Btn>}
        </div>
      )}
      {drive.needsEnd && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[12rem] flex-1"><TextField label="Where it ended" maxLength={80} value={end} onChange={(event) => setEnd(event.target.value)} /></div>
          {drive.suggestEnd && <Btn type="button" onClick={() => setEnd(drive.suggestEnd ?? "")}>Use “{drive.suggestEnd}”</Btn>}
        </div>
      )}
      <div><Btn type="submit" variant="primary" disabled={pending || (!start.trim() && !end.trim())}>Save name</Btn></div>
    </form>
  );
}

/** Undo for a fix made earlier. */
export function UndoFix({ driveId }: { driveId: number }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  return (
    <Btn disabled={pending} onClick={() => run(async () => {
      const result = await removeDriveFix(driveId);
      if (result.ok) toast.success(result.message); else toast.error(result.message);
      router.refresh();
    })}>Undo fix</Btn>
  );
}
