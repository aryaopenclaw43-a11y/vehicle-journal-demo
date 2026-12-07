"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Btn, Card, SelectMenu, Switch, TextField } from "@/components/kit";
import { usePrivacy } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import { saveDriveReason, saveHomeMotivation } from "./actions";

export function MotivationSettings({ enabled, text, photo, photos }: {
  enabled: boolean; text: string; photo: string; photos: { value: string; label: string }[];
}) {
  const privacy = usePrivacy();
  const [ready, setReady] = useState(false);
  const [pending, run] = useTransition();
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(enabled);
  const [reason, setReason] = useState(text);
  const [selected, setSelected] = useState(photo);
  const [state, save, saving] = useActionState(saveDriveReason, null);
  useEffect(() => setReady(true), []);
  return (
    <Card title="Motivation">
      <div className="flex items-center justify-between gap-3">
        <p className="t-subhead text-text-2">Show the nudge, weekly rhythm and payoff milestones.</p>
        <Switch aria-label="Motivation" checked={open} disabled={pending} onCheckedChange={(value) => run(async () => {
          setOpen(value);
          if (await saveHomeMotivation(value)) {
            setStatus("");
            toast.success("Motivation setting saved.");
          } else {
            setOpen(!value);
            setStatus("Couldn’t save the Motivation setting.");
          }
        })} />
      </div>
      {status && <p role="alert" className="t-footnote text-bad">{status}</p>}
      {ready && !privacy && (
        <form action={save} className="mt-4 flex flex-col gap-3 border-t border-separator pt-4">
          <TextField label="Why I drive" name="reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={140} />
          <SelectMenu label="Vault photo" name="photo" value={selected} onChange={setSelected} options={[{ value: "", label: "No photo" }, ...photos]} />
          {!photos.length && <Link href="/mind/files" className="inline-flex min-h-11 items-center text-champagne">Open vault files</Link>}
          <div><Btn type="submit" disabled={saving}>Save Why I drive</Btn></div>
          {state && <p role={state.ok ? "status" : "alert"} className={state.ok ? "t-footnote text-text-2" : "t-footnote text-bad"}>{state.message}</p>}
        </form>
      )}
    </Card>
  );
}
