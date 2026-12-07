"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";

import { Btn, Card } from "@/components/kit";
import { DEFAULT_WORLD, journalTheme } from "@/lib/journal-themes";
import { setWorld, useWorld, WORLDS, type WorldId } from "@/lib/worlds";

export function WorldsPanel() {
  const previewRegion = useRef<HTMLElement>(null);
  const world = useWorld();
  const requested = useSearchParams().get("world");
  const [selection, setSelection] = useState<{ request: string | null; world: WorldId } | null>(null);
  const [lastChange, setLastChange] = useState<{ from: WorldId; to: WorldId } | null>(null);
  const [status, setStatus] = useState("");
  const preview = selection?.request === requested ? selection.world : requested;
  const candidate = WORLDS.find((item) => item.id === preview);
  const undo = world === lastChange?.to ? lastChange.from : null;

  return <div className="grid gap-4">
    {(candidate || undo) && <section ref={previewRegion} tabIndex={-1} aria-label="Theme preview"><Card title={candidate ? `Preview · ${candidate.label}` : "Dashboard theme"}>
      {candidate && <>
        <img className="mb-3 max-h-56 w-full rounded-xl border object-cover" src={`/views/home-themes/${journalTheme(candidate.id)?.id ?? DEFAULT_WORLD}.webp`}
          width={800} height={360} alt="" />
        <div className="mb-3 flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4" style={{ backgroundColor: candidate.swatch[0], color: candidate.swatch[1] }}>
          <span className="font-semibold">{candidate.label}</span><span className="text-sm">Selected accent</span>
        </div>
        <p className="mb-3 text-sm text-text-2">{candidate.line}</p>
      </>}
      <div className="flex flex-wrap gap-2">
        {candidate && <Btn variant="primary" disabled={world === candidate.id} onClick={() => {
          setLastChange({ from: world, to: candidate.id });
          const saved = setWorld(candidate.id);
          setStatus(saved ? `${candidate.label} applied.` : `${candidate.label} applied for this visit. Browser storage is unavailable.`);
        }}>{world === candidate.id ? "In use" : `Apply ${candidate.label}`}</Btn>}
        {undo && <Btn onClick={() => {
          setWorld(undo);
          setLastChange(null);
          setStatus(`${WORLDS.find((option) => option.id === undo)?.label} restored.`);
        }}>Undo theme change</Btn>}
      </div>
    </Card></section>}
    <p role="status" className="sr-only">{status}</p>
    <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="sr-only">Dashboard theme</legend>
      {WORLDS.map((option) => (
        <Card key={option.id} title={option.label}>
          <button type="button" aria-pressed={candidate?.id === option.id} aria-label={`Preview ${option.label}`}
            onClick={() => {
              setSelection({ request: requested, world: option.id });
              setStatus(`Previewing ${option.label}.`);
              requestAnimationFrame(() => previewRegion.current?.focus());
            }}
            className="press grid w-full min-h-11 gap-2 rounded-xl border p-3 text-left aria-pressed:border-champagne aria-pressed:ring-2 aria-pressed:ring-champagne">
            <span className="flex h-10 overflow-hidden rounded-lg" aria-hidden="true">
              <span className="flex-1" style={{ background: option.swatch[0] }} />
              <span className="w-1/3" style={{ background: option.swatch[1] }} />
            </span>
            <span className="t-subhead text-text-2">{option.line}</span>
            <span className="text-sm">{world === option.id ? "In use" : "Preview"}</span>
          </button>
        </Card>
      ))}
    </fieldset>
  </div>;
}
