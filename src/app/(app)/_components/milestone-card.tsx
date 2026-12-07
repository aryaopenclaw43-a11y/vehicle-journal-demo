"use client";

import { useState } from "react";

import { Sparkles } from "lucide-react";

import { Btn } from "@/components/kit";
import { PosterButtons } from "@/components/poster-buttons";
import { useMotionOff } from "@/lib/motion-pref";

import { dismissMilestone } from "../milestone-actions";

/** L6: a full-screen card, once per milestone. It fades in and out with opacity only, and is still under reduced motion. */
export function MilestoneCard({ m }: { m: { key: string; label: string; detail: string } }) {
  const [open, setOpen] = useState(true);
  const still = useMotionOff();
  if (!open) return null;
  const close = () => {
    setOpen(false);
    void dismissMilestone(m.key);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`Milestone: ${m.label}`} className="cut-in fixed inset-0 z-[80] grid place-items-center bg-[var(--bg)] px-6 text-center">
      {/* G2 (8): the gold-flow clip plays softly behind the card; a still picture with motion off. */}
      {still ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/scenes/gold-flow-960.webp" alt="" aria-hidden="true" className="absolute inset-0 size-full object-cover opacity-25" />
      ) : (
        <video src="/scenes/gold-flow.mp4" autoPlay muted loop playsInline preload="none" inert className="absolute inset-0 size-full object-cover opacity-30" />
      )}
      <div className="relative flex max-w-md flex-col items-center gap-4">
        <Sparkles className="size-10 text-champagne" strokeWidth={1.5} aria-hidden />
        <p className="t-caption tracking-wide text-text-3 uppercase">A milestone</p>
        <h2 className="t-large-title">{m.label}</h2>
        <p className="t-body text-text-2">{m.detail}</p>
        <Btn variant="primary" onClick={close} autoFocus className="mt-4">
          Keep going
        </Btn>
        <PosterButtons name={`milestone-${m.key}`} className="flex flex-wrap justify-center gap-2" build={async () => ({ title: m.label, sub: new Date().toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" }), lines: [m.detail] })} />
      </div>
    </div>
  );
}
