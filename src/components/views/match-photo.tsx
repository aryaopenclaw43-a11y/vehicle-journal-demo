"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { useDiscreet } from "@/lib/motion-pref";

type Outcome = { ok: true; driveId: number; day: string } | { ok: false; message: string };

export function MatchPhoto() {
  const discreet = useDiscreet();
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Outcome | null>(null);
  async function submit(file?: File) {
    if (!file || pending.current || discreet) return;
    pending.current = true;
    setBusy(true);
    setResult(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/photos/match", { method: "POST", body: form });
      const outcome = await response.json() as Outcome;
      setResult(outcome);
      if (outcome.ok) router.refresh();
    } catch {
      setResult({ ok: false, message: "The photo could not be uploaded." });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (discreet) return null;
  return <div className="grid gap-2" data-private>
    <label className="grid min-h-11 gap-2 rounded-xl border border-dashed p-3 text-sm"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => { event.preventDefault(); void submit(event.dataTransfer.files[0]); }}>
      <span>Match a JPEG to a drive</span>
      <input type="file" accept="image/jpeg,image/heic,.heic" disabled={busy} onChange={(event) => {
        void submit(event.currentTarget.files?.[0]);
        event.currentTarget.value = "";
      }} />
      <span className="text-text-2">Choose or drop a photo with a capture time and GPS location.</span>
    </label>
    <div role="status" className="text-sm">
      {busy ? "Matching photo…" : result?.ok ? <Link className="inline-flex min-h-11 items-center text-champagne" href={`/drives/${result.driveId}`}>Open the matched drive · {result.day}</Link> : result?.message}
    </div>
  </div>;
}
