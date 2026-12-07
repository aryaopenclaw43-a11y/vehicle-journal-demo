"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { money } from "@/lib/format";
import { MiniTrail } from "@/components/mini-trail";
import { useDiscreet, useHideAmounts, useMotionAllowed } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";
import type { StoryLine } from "@/server/story";
import type { StoryPhoto } from "@/server/story-life";

export function StoryTrail({ driveId }: { driveId: number }) {
  const discreet = useDiscreet();
  return discreet ? null : <MiniTrail driveId={driveId} lazy />;
}

export function StoryCount({ value }: { value: number }) {
  const motion = useMotionAllowed();
  const target = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!motion || !target.current || !("IntersectionObserver" in window)) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const advance = (now: number) => {
        const progress = Math.max(0, Math.min(1, (now - start) / 650));
        setShown(Math.round(value * (1 - (1 - progress) ** 3)));
        if (progress < 1) frame = requestAnimationFrame(advance);
      };
      frame = requestAnimationFrame(advance);
    }, { threshold: 0.6 });
    observer.observe(target.current);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [motion, value]);
  return <span ref={target}><span className="sr-only">{value.toLocaleString("en-CA")}</span><span aria-hidden="true">{(motion ? shown : value).toLocaleString("en-CA")}</span></span>;
}

export function StoryQuote({ day, lines }: { day: string; lines: StoryLine[] }) {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  if (discreet) return null;
  return (
    <figure data-private className="mt-4 border-l-2 border-champagne pl-4">
      <blockquote className="t-serif text-lg">{lines.flatMap((line) => [...line, " "]).map((bit) => typeof bit === "string" ? bit : hide ? "$•••" : money(bit.amt, true)).join("").trim()}</blockquote>
      <figcaption className="text-sm text-text-2"><Link href={`/?view=board&diary=${day}`} className="inline-flex min-h-11 items-center underline">The car’s diary · {day}</Link></figcaption>
    </figure>
  );
}

export function StoryEnding({ saved, next }: { saved: CarSnapshot["saved"]; next: { key: string; label: string; left: string }[] }) {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  return (
    <footer id="story-end" className="grid gap-3 rounded-2xl border bg-surface-1 p-4">
      <h3 className="t-serif text-2xl">Today</h3>
      <p className="text-text-2">{saved.battery == null ? "Waiting for a battery reading." : `Last saved battery ${Math.round(saved.battery)}%`}{saved.range != null && ` · ${Math.round(saved.range)} km rated range`}</p>
      {!discreet && next.length > 0 && (
        <section data-private className="border-t pt-3">
          <h4 className="font-semibold">Next milestones</h4>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {next.map(({ key, label, left }) => {
              const masked = hide && key.startsWith("gas-");
              return <li key={key} className="rounded-lg border bg-surface-2 p-3"><strong>{masked ? "Gas savings milestone" : label}</strong><p className="text-sm text-text-2">{masked ? "$••• to go" : left}</p></li>;
            })}
          </ul>
        </section>
      )}
      <Link href="/money/milestones" className="inline-flex min-h-11 items-center text-champagne underline">See the road to zero</Link>
    </footer>
  );
}

export function StoryPhotos({ photos }: { photos: StoryPhoto[] }) {
  const discreet = useDiscreet();
  if (discreet || !photos.length) return null;
  return (
    <ul data-private aria-label="Photos from this season" className="mt-4 grid gap-3 sm:grid-cols-3">
      {photos.map((photo) => (
        <li key={photo.filename}>
          <Link href={`/drives/${photo.driveId}`} className="block rounded-xl border bg-surface-1 p-2 hover:bg-surface-2">
            {/* biome-ignore lint/performance/noImgElement: authenticated local album image */}
            <img src={`/api/photos/drive/${encodeURIComponent(photo.filename)}`} alt="Open the associated drive" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-lg object-cover" />
            <span className="mt-1 block text-sm text-text-2">{photo.day}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function StoryPlayback() {
  const motion = useMotionAllowed();
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!motion || !playing) return;
    const end = document.getElementById("story-end");
    if (!end) return;
    let target = window.scrollY;
    let previous: number | null = null;
    let frame = 0;
    const stop = () => setPlaying(false);
    const tick = (now: number) => {
      if (end.getBoundingClientRect().bottom <= innerHeight || target >= document.documentElement.scrollHeight - innerHeight) {
        stop();
        return;
      }
      if (previous !== null) target += Math.min(now - previous, 50) * 0.048;
      previous = now;
      window.scrollTo({ top: target, behavior: "instant" });
      frame = requestAnimationFrame(tick);
    };
    const pauseEvents = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    const pause = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("#story-playback")) return;
      stop();
    };
    for (const event of pauseEvents) window.addEventListener(event, pause, { passive: true });
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      for (const event of pauseEvents) window.removeEventListener(event, pause);
    };
  }, [motion, playing]);

  return (
    <button id="story-playback" type="button" disabled={!motion} onClick={() => setPlaying((value) => !value)} className="press inline-flex min-h-11 items-center rounded-full border px-3 text-sm disabled:opacity-60">
      {!motion ? "Motion is off" : playing ? "Pause scrolling" : "Play the story"}
    </button>
  );
}
