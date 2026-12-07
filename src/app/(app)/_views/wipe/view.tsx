"use client";

import { useState } from "react";

import { useMotionAllowed } from "@/lib/motion-pref";

/**
 * The Wipe (work order 8, item 110): one slider that moves the same car between four looks. The four generated pictures share a viewpoint but do not line up
 * exactly, so the looks cross-fade instead of wiping edge to edge. Picture views only; nothing here is a reading.
 */
const LOOKS = [
  { id: "assembled", label: "The car", line: "The assembled car, graded like the rest of the journal." },
  { id: "xray", label: "X-Ray", line: "The same car drawn as an X-Ray: body outline and the systems inside it." },
  { id: "thermal", label: "Thermal", line: "The car in heat colours. This picture is an illustration, not a reading; the live heat view is Thermal." },
  { id: "exploded", label: "Exploded", line: "The car taken apart. Open Anatomy to tap any part." },
] as const;

export function WipeView() {
  const [v, setV] = useState(0); // 0 to 3, fractional while the slider moves
  const motion = useMotionAllowed();
  const nearest = Math.round(v);
  const look = LOOKS[nearest];
  const opacity = (i: number) => Math.max(0, 1 - Math.abs(v - i));
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-3">
      <div className="relative w-full overflow-hidden rounded-[28px] border bg-black" style={{ aspectRatio: "16 / 9" }}>
        {LOOKS.map((l, i) => (
          // biome-ignore lint/performance/noImgElement: local generated stills
          <img
            key={l.id}
            src={`/views/wipe/${l.id}-1344.webp`}
            srcSet={`/views/wipe/${l.id}-720.webp 720w, /views/wipe/${l.id}-1344.webp 1344w`}
            sizes="(min-width: 1024px) 1024px, 100vw"
            alt={i === nearest ? `${l.label}: ${l.line}` : ""}
            aria-hidden={i !== nearest}
            decoding="async"
            className="absolute inset-0 size-full object-cover"
            style={{ opacity: opacity(i), transition: motion ? "opacity 120ms linear" : undefined }}
          />
        ))}
      </div>
      <div className="grid gap-2">
        <label htmlFor="wipe-slider" className="t-footnote text-text-3">
          Wipe between the four looks
        </label>
        <input id="wipe-slider" type="range" min={0} max={3} step={0.01} value={v} onChange={(e) => setV(Number(e.target.value))} aria-valuetext={look.label} className="h-11 w-full" />
        <fieldset aria-label="Looks" className="min-w-0 flex flex-wrap gap-2">
          {LOOKS.map((l, i) => (
            <button key={l.id} type="button" aria-pressed={nearest === i && Math.abs(v - i) < 0.05} onClick={() => setV(i)} className="press min-h-11 rounded-full border px-3 text-sm aria-pressed:border-champagne">
              {l.label}
            </button>
          ))}
        </fieldset>
        <p className="t-subhead text-text-2">{look.line}</p>
        <p className="t-footnote text-text-3">Four generated illustrations from one viewpoint. They do not line up exactly, so the looks cross-fade.</p>
      </div>
    </div>
  );
}
