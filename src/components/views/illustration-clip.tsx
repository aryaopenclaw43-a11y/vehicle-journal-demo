"use client";

import { useState } from "react";

import { useMotionAllowed } from "@/lib/motion-pref";

import { ClipLayer } from "./clip-layer";

export function IllustrationClip({ poster, smallPoster, alt, clip, label, caption, auto = false }: {
  poster: string;
  smallPoster?: string;
  alt: string;
  clip?: string;
  label: string;
  caption: string;
  auto?: boolean;
}) {
  const motion = useMotionAllowed();
  const [{ active, run }, setPlayback] = useState({ active: auto && motion, run: 0 });
  const action = active || run > 0 ? "Replay" : "Play";
  return (
    <figure className="grid gap-2">
      <div className="relative aspect-video overflow-hidden rounded-2xl border bg-black">
        <ClipLayer poster={poster} smallPoster={smallPoster} alt={alt} clip={active ? clip : undefined} run={String(run)} playback="once" onEnded={() => setPlayback({ active: false, run })} />
      </div>
      <figcaption className="t-footnote flex flex-wrap items-center justify-between gap-2 text-text-2">
        <span>{caption}</span>
        {clip ? (
          <button type="button" disabled={!motion} onClick={() => setPlayback({ active: true, run: run + 1 })} className="press min-h-11 rounded-full border px-3 text-sm disabled:opacity-50">
            {motion ? `${action} ${label}` : "Motion is off"}
          </button>
        ) : null}
      </figcaption>
    </figure>
  );
}
