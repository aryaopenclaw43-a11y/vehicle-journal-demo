"use client";

import { useRef, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { FileText, Plus, ShieldCheck, X } from "lucide-react";

import { Btn, Card, DatePicker, EmptyState, SelectMenu, Sheet, TextField } from "@/components/kit";
import { useDiscreet } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";
import type { Doc } from "@/server/ownership";

import { deleteDocument } from "../ownership-actions";

const KINDS = [
  { value: "insurance", label: "Insurance" },
  { value: "registration", label: "Registration" },
  { value: "loan", label: "Loan agreement" },
  { value: "warranty", label: "Warranty" },
  { value: "purchase", label: "Purchase papers" },
  { value: "other", label: "Other" },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.value, k.label]));

function dueText(left: number | null) {
  if (left == null) return null;
  if (left < 0) return `Ran out ${-left} ${-left === 1 ? "day" : "days"} ago`;
  if (left === 0) return "Runs out today";
  return `Runs out in ${left} ${left === 1 ? "day" : "days"}`;
}

export function GloveboxView({ docs, today }: { docs: Doc[]; today: string }) {
  const privacy = useDiscreet();
  const [shown, setShown] = useState(false);
  const [add, setAdd] = useState(false);
  const [view, setView] = useState<Doc | null>(null);
  const router = useRouter();
  const [pending, run] = useTransition();
  const closed = privacy && !shown;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" onClick={() => setAdd(true)}>
          <Plus aria-hidden /> Add a document
        </Btn>
        <Btn asChild>
          <a href="/api/binder">Resale binder (PDF)</a>
        </Btn>
      </div>
      {closed ? (
        <Card className="grid justify-items-start gap-3">
          <p className="t-headline">The glovebox is closed in privacy mode.</p>
          <Btn onClick={() => setShown(true)}>Open it</Btn>
        </Card>
      ) : docs.length === 0 ? (
        <EmptyState icon={ShieldCheck}>Nothing here yet. Add the insurance slip, registration and loan papers so they are one tap away.</EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {docs.map((d) => {
            const due = dueText(d.left);
            return (
              <li key={d.id}>
                <Card className="grid h-full gap-2">
                  <button type="button" onClick={() => d.filename && setView(d)} disabled={!d.filename} className="press flex min-h-14 items-start gap-3 text-left disabled:cursor-default">
                    <FileText className="mt-1 size-6 shrink-0 text-champagne" aria-hidden />
                    <span className="min-w-0">
                      <span className="t-headline block">{d.title}</span>
                      <span className="t-subhead block text-text-2">
                        {KIND[d.kind] ?? d.kind}
                        {d.filename ? "" : " · no file attached"}
                      </span>
                      {due && (
                        <span className={`t-subhead block ${d.left != null && d.left <= 7 ? "text-warn" : "text-text-2"}`}>
                          {due}
                          {d.expires_on ? ` · ${d.expires_on}` : ""}
                        </span>
                      )}
                      {d.note && <span className="t-footnote block text-text-3">{d.note}</span>}
                    </span>
                  </button>
                  <div className="flex gap-2">
                    {d.filename && <Btn onClick={() => setView(d)}>Show full screen</Btn>}
                    <Btn
                      variant="destructive"
                      disabled={pending}
                      onClick={() => {
                        if (!confirm(`Remove ${d.title} from the glovebox?`)) return;
                        run(async () => {
                          const r = await deleteDocument(d.id);
                          if (r.ok) {
                            toast.success(r.message);
                            router.refresh();
                          } else toast.error(r.message);
                        });
                      }}
                    >
                      Remove
                    </Btn>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <AddSheet open={add} onOpenChange={setAdd} today={today} />

      {view?.filename && (
        <dialog ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal(); }} onClose={() => setView(null)} aria-label={view.title} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col bg-white text-black open:flex">
          <div className="flex items-center justify-between gap-3 p-3">
            <p className="text-lg font-semibold">{view.title}</p>
            <button type="button" aria-label="Close" onClick={(event) => event.currentTarget.closest("dialog")?.close()} className="grid size-14 place-items-center rounded-full bg-black/10">
              <X className="size-7" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            {view.mime === "application/pdf" ? (
              <iframe title={view.title} src={`/api/documents/file/${view.filename}`} className="h-full w-full border-0" />
            ) : (
              // biome-ignore lint/performance/noImgElement: private document served by this app
              <img src={`/api/documents/file/${view.filename}`} alt={view.title} className="mx-auto max-h-full max-w-full object-contain" />
            )}
          </div>
        </dialog>
      )}
    </>
  );
}

function AddSheet({ open, onOpenChange, today }: { open: boolean; onOpenChange: (o: boolean) => void; today: string }) {
  const [kind, setKind] = useState("insurance");
  const [exp, setExp] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.set("kind", kind);
    fd.set("expires_on", exp);
    try {
      const r = await fetch("/api/documents", { method: "POST", body: fd });
      const j = (await r.json()) as { ok: boolean; message: string };
      if (j.ok) {
        toast.success("Added to the glovebox");
        onOpenChange(false);
        form.current?.reset();
        setExp("");
        router.refresh();
      } else setError(j.message);
    } catch {
      setError("Couldn't save it.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Add a document">
      <form ref={form} onSubmit={submit} className="flex flex-col gap-4">
        <SelectMenu label="Kind" value={kind} onChange={setKind} options={KINDS} className="w-full" />
        <TextField label="Name" name="title" required maxLength={120} placeholder="For example: Policy 2026" />
        <DatePicker label="Runs out on (optional)" name="expires_on_view" value={exp || today} onChange={setExp} />
        <p className="t-footnote -mt-2 text-text-3">{exp ? `Reminder date: ${exp}` : "No date chosen, so no reminder will be set."}</p>
        <label className="flex flex-col gap-1.5">
          <span className="t-subhead text-text-2">Photo or PDF (optional, up to 10 MB)</span>
          <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="t-subhead min-h-11" />
        </label>
        <TextField label="Note (optional)" name="note" maxLength={500} />
        {error && (
          <p role="alert" className="t-subhead text-bad">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={() => onOpenChange(false)}>
            Cancel
          </Btn>
          <Btn type="submit" variant="primary" className="flex-1" disabled={busy}>
            Add
          </Btn>
        </div>
      </form>
    </Sheet>
  );
}
