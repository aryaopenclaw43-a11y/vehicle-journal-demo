"use client";

import { useState } from "react";

import { Download, NotebookPen } from "lucide-react";

import { Btn } from "@/components/kit/button";
import { type PosterInput, renderPoster } from "@/lib/poster";
import { usePrivacy } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";

/**
 * G5 (17): "Download poster" and "Save to Digital mind". The poster is drawn in this browser from the input given by `build`;
 * nothing is uploaded anywhere but this PC's own vault. With privacy mode on, place names are left off.
 */
export function PosterButtons({ build, name, className }: { build: () => Promise<PosterInput>; name: string; className?: string }) {
  const privacy = usePrivacy();
  const [busy, setBusy] = useState(false);

  async function make() {
    const input = await build();
    return renderPoster(privacy ? { ...input, title: input.privateTitle ?? input.title, places: null } : input);
  }
  async function download() {
    setBusy(true);
    try {
      const blob = await make();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't make the poster.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    try {
      const blob = await make();
      const form = new FormData();
      form.set("file", new File([blob], `${name}.png`, { type: "image/png" }));
      form.set("target", "Home");
      form.set("caption", "Poster made in the journal");
      const res = await fetch("/api/mind/files", { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Couldn't save it.");
      toast.success("Saved to Digital mind");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save the poster.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={className ?? "flex flex-wrap gap-2"}>
      <Btn variant="secondary" disabled={busy} onClick={download}>
        <Download aria-hidden /> Download poster
      </Btn>
      <Btn variant="secondary" disabled={busy} onClick={save}>
        <NotebookPen aria-hidden /> Save to Digital mind
      </Btn>
    </div>
  );
}
