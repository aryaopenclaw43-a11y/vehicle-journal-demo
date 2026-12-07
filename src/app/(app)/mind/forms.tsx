"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Btn } from "@/components/kit";
import { rebuildMind, saveMind } from "./actions";

export function RebuildVault() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-2">
      <Btn
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            setMessage(await rebuildMind());
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Rebuilding…" : "Rebuild all notes"}
      </Btn>
      <p role="status" className="t-footnote">
        {message}
      </p>
    </div>
  );
}

export function OwnerNotes({ id, text }: { id: string; text: string }) {
  const [value, setValue] = useState(text);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          setMessage(await saveMind(id, value));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="mind-owner" className="t-headline">
        My notes
      </label>
      <textarea
        id="mind-owner"
        className="min-h-36 w-full rounded-xl border bg-surface-2 p-3"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={100000}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Btn type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save notes"}
        </Btn>
        <span role="status">{message}</span>
      </div>
    </form>
  );
}

export function AddFile({ targets }: { targets: { id: string; title: string }[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) {
      setMessage("Choose a file first.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData(e.currentTarget);
      form.set("file", file);
      const response = await fetch("/api/mind/files", { method: "POST", body: form });
      const out = await response.json();
      if (!response.ok) {
        setMessage(out.error ?? "Could not save the file.");
        return;
      }
      router.push(`/mind?note=${encodeURIComponent(out.note)}`);
    } catch {
      setMessage("Could not save the file.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <fieldset className="grid gap-2 rounded-2xl border border-dashed p-4" ref={(node) => {
        if (!node) return;
        const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
        const drop = (e: DragEvent) => {
          if (!e.dataTransfer?.files.length) return;
          e.preventDefault();
          setFile(e.dataTransfer.files.item(0));
        };
        node.addEventListener("dragover", over);
        node.addEventListener("drop", drop);
        return () => { node.removeEventListener("dragover", over); node.removeEventListener("drop", drop); };
      }}>
        <legend className="sr-only">File to attach</legend>
        <label htmlFor="mind-file">Choose or drop a file</label>
        <input
          id="mind-file"
          type="file"
          className="min-h-11 w-full"
          onChange={(e) => setFile(e.target.files?.item(0) ?? null)}
        />
        <label htmlFor="mind-camera" className="md:hidden">
          Take a photo
        </label>
        <input
          id="mind-camera"
          type="file"
          accept="image/*"
          capture="environment"
          className="min-h-11 w-full md:hidden"
          onChange={(e) => setFile(e.target.files?.item(0) ?? null)}
        />
        <p className="t-footnote text-text-2">
          {file?.name ?? "Photos, PDFs, media and Office documents up to 25 MB."}
        </p>
      </fieldset>
      <label className="grid gap-1">
        Attach to
        <select name="target" className="min-h-11 w-full rounded-xl border bg-surface-2 px-3">
          <option value="">Today</option>
          {targets.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        Caption
        <input name="caption" maxLength={3000} className="min-h-11 rounded-xl border bg-surface-2 px-3" />
      </label>
      <Btn type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save to vault"}
      </Btn>
      <span role="status">{message}</span>
    </form>
  );
}
