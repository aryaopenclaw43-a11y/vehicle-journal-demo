"use client";

import { useState } from "react";

import { Btn } from "@/components/kit/button";

export function Postcard({ day, temperature, stamp, diary, target }: {
  day: string; temperature: string; stamp: string; diary: string[]; target: string;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const art = `/api/daily-cover?day=${day}`;

  async function exportCard(save: boolean) {
    setBusy(true);
    setStatus("");
    try {
      const picture = new Image();
      picture.src = art;
      const [{ postcardPdf }] = await Promise.all([import("@/lib/print-templates"), picture.decode()]);
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 800;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser could not draw the postcard.");
      const scale = canvas.width / picture.naturalWidth;
      context.drawImage(picture, 0, (canvas.height - picture.naturalHeight * scale) / 2, canvas.width, picture.naturalHeight * scale);
      const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The postcard could not be drawn."));
      }, "image/png"));
      const bytes = await postcardPdf({ png: await png.arrayBuffer(), day, temperature, stamp, diary });
      const file = new File([new Uint8Array(bytes)], `journal-postcard-${day}.pdf`, { type: "application/pdf" });
      if (save) {
        const form = new FormData();
        form.set("file", file);
        form.set("target", target);
        form.set("caption", `Postcard for ${day}`);
        const response = await fetch("/api/mind/files", { method: "POST", body: form });
        if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? "The postcard could not be saved.");
        setStatus("Postcard saved to Digital mind.");
      } else {
        const link = document.createElement("a");
        const url = URL.createObjectURL(file);
        link.href = url;
        link.download = file.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        setStatus("Postcard PDF prepared.");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The postcard could not be prepared.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="grid gap-3">
    <div className="grid gap-3 md:grid-cols-2">
      <figure className="overflow-hidden rounded-xl border bg-surface-1">
        {/* biome-ignore lint/performance/noImgElement: private same-origin art is also rendered to the postcard canvas. */}
        <img src={art} alt="Artwork from the day’s recorded activity" className="aspect-[3/2] w-full object-cover" />
        <figcaption className="p-3 text-sm text-text-2">Front · {day}</figcaption>
      </figure>
      <section className="grid content-start gap-2 rounded-xl border bg-surface-1 p-4" aria-label="Back of the postcard">
        <h2 className="t-headline">Postcard</h2>
        <p className="text-sm text-text-2">{day} · {temperature}</p>
        <p className="w-fit rounded border-2 border-dashed px-3 py-2 text-sm">{stamp}</p>
        {diary.length ? diary.map((text, index) => <p key={`${index}-${text}`}>{text}</p>) : <p>No diary line was recorded for this day.</p>}
      </section>
    </div>
    <div className="flex flex-wrap gap-2">
      <Btn disabled={busy} onClick={() => { void exportCard(false); }}>Download two-sided PDF</Btn>
      <Btn disabled={busy} onClick={() => { void exportCard(true); }}>Save to Digital mind</Btn>
    </div>
    <p role="status" className="text-sm text-text-2">{status}</p>
  </div>;
}
