"use client";

import { type ReactNode, useEffect, useState } from "react";

import { Sheet } from "@/components/kit";
import { PictureStrip, type StripPicture } from "@/components/views/picture-strip";
import { Turntable } from "@/components/stage3d/turntable";
import { sunTimes } from "@/lib/sun";

const LINEUP: StripPicture[] = [
  ["front-three-quarter", "Front three-quarter"],
  ["side", "Side"],
  ["rear-three-quarter", "Rear three-quarter"],
  ["top", "From above"],
  ["wheel", "Aero wheel"],
  ["headlight", "Headlight"],
  ["taillight", "Taillight"],
].map(([file, label]) => ({
  src: `/views/showroom/${file}`,
  alt: `Model 3 Highland, ${label.toLowerCase()}`,
  caption: label,
  widths: [1344, 720],
  contain: true,
}));

export type StageState = "charging" | "driving" | "asleep" | "idle";

/**
 * C1: the stage behind the hero. A dim showroom wall, a lit floor with a soft reflection, a ceiling light bar and CSS-only
 * state lighting (charging, driving, asleep, cold, warm). The bar's bright spot follows the sun from east to west through
 * the day and becomes a cool moonlight wash at night. The live values and the car stay in BatteryHero, passed in as children.
 */
export function ShowroomStage({ state, kw, tempC, children }: { state: StageState; kw: number | null; tempC: number | null; children: ReactNode }) {
  // The sun is worked out in the browser only, so the first paint matches the server.
  const [sun, setSun] = useState<{ x: number; night: boolean } | null>(null);
  useEffect(() => {
    const calc = () => {
      const now = new Date();
      const t = sunTimes(now);
      if (!t) return setSun({ x: 50, night: false });
      const f = (now.getTime() - t.sunrise.getTime()) / (t.sunset.getTime() - t.sunrise.getTime());
      setSun(f < 0 || f > 1 ? { x: 50, night: true } : { x: 12 + 76 * f, night: false });
    };
    calc();
    const id = window.setInterval(calc, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // H1 (11): after 60 s without input (desktop only) the panels soften and the stage light breathes; any input restores it.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let t = window.setTimeout(() => setIdle(true), 60_000);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setIdle(true), 60_000);
    };
    const ev = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
    for (const e of ev) window.addEventListener(e, wake, { passive: true });
    return () => {
      window.clearTimeout(t);
      for (const e of ev) window.removeEventListener(e, wake);
    };
  }, []);

  // E2 (work order 9): "Step inside" puts the car on a turntable in the dark; Esc or the button comes back.
  const [inside, setInside] = useState(false);
  const [lineupOpen, setLineupOpen] = useState(false);
  useEffect(() => {
    if (!inside) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setInside(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [inside]);

  const temp = tempC == null ? "mild" : tempC < 0 ? "cold" : tempC > 25 ? "warm" : "mild";
  // 4 s when slow, 2 s at 22 kW and above.
  const period = 4 - (Math.min(Math.max(kw ?? 0, 0), 22) / 22) * 2;

  return (
    <div
      className="stage relative flex h-[clamp(420px,52vh,600px)] flex-col overflow-hidden rounded-[inherit] max-lg:h-[max(340px,46vh)]"
      data-state={state}
      data-idle={idle ? "1" : undefined}
      data-temp={temp}
      data-night={sun?.night ? "true" : "false"}
      style={{ "--charge-period": `${period.toFixed(1)}s` } as React.CSSProperties}
    >
      <div aria-hidden="true" className="stage-dim pointer-events-none absolute inset-0 -z-10">
        <picture>
          <source media="(max-width: 767px)" srcSet="/scenes/showroom-wall-960.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/scenes/showroom-wall-1920.webp" alt="" decoding="async" className="stage-wall absolute inset-0 size-full object-cover" />
        </picture>
        <div className="stage-tint absolute inset-0" />
        <div className="stage-floor absolute inset-x-0 top-[72%] bottom-0" />
        <div className="stage-reflect absolute top-[70%] left-1/2 h-[8%] w-[46%] -translate-x-1/2" />
        <div className="stage-charge absolute top-[52%] left-[6%] h-[34%] w-[34%]" />
        <div className="stage-bar absolute inset-x-[6%] top-3 h-[3px] overflow-hidden rounded-full">
          <div className="stage-sweep absolute inset-y-0 left-0 w-1/3" />
        </div>
        <div className="stage-spot absolute top-3 h-24 w-[44%] -translate-x-1/2" style={{ left: `${sun?.x ?? 50}%` }} />
      </div>
      {children}
      {inside ? (
        <div className="absolute inset-0 z-30 bg-[#07080b]">
          <Turntable drift />
          <button type="button" onClick={() => setInside(false)} className="press absolute top-3 right-3 min-h-11 rounded-full border bg-black/60 px-4 text-sm text-white backdrop-blur">Back to the showroom</button>
        </div>
      ) : (
        <div className="absolute inset-x-3 bottom-3 z-20 flex flex-wrap gap-2">
          <button type="button" onClick={() => setInside(true)} className="press min-h-11 rounded-full border bg-black/65 px-4 text-sm text-white backdrop-blur">Step inside (3D)</button>
          <button type="button" onClick={() => setLineupOpen(true)} className="press min-h-11 rounded-full border bg-black/65 px-4 text-sm text-white backdrop-blur">Studio views</button>
        </div>
      )}
      <Sheet open={lineupOpen} onOpenChange={setLineupOpen} title="Studio views" className="md:w-[760px]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="t-footnote text-text-2">Generated illustrations of the Model 3 Highland.</p>
          <button type="button" onClick={() => setLineupOpen(false)} className="press min-h-11 rounded-full border px-3 text-sm">Close views</button>
        </div>
        <PictureStrip pictures={LINEUP.slice(0, 4)} eager />
        <h3 className="t-headline mt-5 mb-2">Details</h3>
        <PictureStrip pictures={LINEUP.slice(4)} />
      </Sheet>
    </div>
  );
}
