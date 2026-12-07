"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { motionAllowed, useHideAmounts, usePrivacy } from "@/lib/motion-pref";

import { type Caseback, CasebackFace } from "./caseback";
import { Card } from "./card";
import { TONE_VAR, type Tone } from "./gauges";

/**
 * F1: a watch-dial gauge. Sixty fine ticks and twelve heavier ones, a thin hand that sweeps from 12 o'clock to its value
 * (about 900 ms, instant with motion off), the value in the centre and a caption beneath in the serif face. `tick` marks
 * a target on the dial (the loan payment, for example). With `hidden` the hand parks at 12 and the value is covered.
 */
export function Dial({
  value,
  tick,
  center,
  caption,
  tone = "accent",
  size = 200,
  hidden = false,
  label,
  className,
  hand2,
}: {
  /** A second, thinner hand in the info tone, for two times on one dial (the charge-by clock). 0 to 1 of the way round. */
  hand2?: number | null;
  /** 0 to 1 of the way round. */
  value: number;
  /** Where a mark sits on the dial, also 0 to 1. */
  tick?: number | null;
  center: ReactNode;
  caption?: ReactNode;
  tone?: Tone;
  size?: number;
  hidden?: boolean;
  label: string;
  className?: string;
}) {
  const [drawn, setDrawn] = useState(false);
  const motion = useRef(true);
  useEffect(() => {
    motion.current = motionAllowed();
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const v = hidden ? 0 : Math.max(0, Math.min(1, value));
  const angle = drawn ? v * 360 : 0;
  const color = TONE_VAR[tone] ?? "var(--accent)";
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i * 6 * Math.PI) / 180;
    const big = i % 5 === 0;
    const r1 = big ? 78 : 83;
    return { x1: 100 + 90 * Math.sin(a), y1: 100 - 90 * Math.cos(a), x2: 100 + r1 * Math.sin(a), y2: 100 - r1 * Math.cos(a), big, lit: i / 60 <= v && v > 0 };
  });
  return (
    <figure className={cn("m-0 grid justify-items-center gap-2", className)} style={{ "--s": `${size}px` } as CSSProperties}>
      <div role="img" aria-label={label} className="relative size-(--s)">
        <svg viewBox="0 0 200 200" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <circle cx="100" cy="100" r="96" fill="none" stroke="var(--separator-strong)" strokeWidth="1" />
          {ticks.map((t, i) => (
            <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={t.lit ? color : "var(--text)"} strokeOpacity={t.lit ? 0.95 : t.big ? 0.55 : 0.28} strokeWidth={t.big ? 2.2 : 1} strokeLinecap="round" />
          ))}
          {tick != null && tick > 0 && tick <= 1 && !hidden && (
            <g transform={`rotate(${tick * 360} 100 100)`}>
              <path d="M100 6 L95 -3 H105 Z" fill="var(--text)" />
              <line x1="100" y1="10" x2="100" y2="22" stroke="var(--text)" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          )}
          <g
            style={{ transform: `rotate(${angle}deg)`, transformOrigin: "100px 100px", transition: motion.current ? "transform 900ms var(--ease-out)" : "none" }}
          >
            <line x1="100" y1="112" x2="100" y2="28" stroke={color} strokeWidth="2" strokeLinecap="round" />
            <circle cx="100" cy="100" r="4.5" fill={color} />
          </g>
          {hand2 != null && (
            <g style={{ transform: `rotate(${hidden || !drawn ? 0 : Math.max(0, Math.min(1, hand2)) * 360}deg)`, transformOrigin: "100px 100px", transition: motion.current ? "transform 900ms var(--ease-out)" : "none" }}>
              <line x1="100" y1="108" x2="100" y2="40" stroke="var(--info)" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          )}
          <circle cx="100" cy="100" r="2" fill="var(--surface-1)" />
        </svg>
        <div className="absolute inset-0 grid place-items-center pt-[34%] text-center">{center}</div>
      </div>
      {caption && <figcaption className="t-serif max-w-[16rem] text-center text-text-2">{caption}</figcaption>}
    </figure>
  );
}

/** A dial that turns over to its gear caseback while "Show the bones" is on (see globals.css). Without a caseback it is just the dial. */
function FlippableDial({ item, size, hidden, className }: { item: DialItem; size: number; hidden: boolean; className?: string }) {
  const front = <Dial value={item.value} tick={item.tick} tone={item.tone} center={item.center} caption={item.caption} label={item.label} size={size} hidden={hidden} className={className} />;
  if (!item.caseback) return front;
  return (
    <div className="bones-flip">
      <div className="bones-front">{front}</div>
      <div className="bones-back"><CasebackFace caseback={item.caseback} value={item.value} size={size} label={item.label} /></div>
    </div>
  );
}

export type DialItem = {
  key: string;
  title: string;
  value: number;
  tick?: number | null;
  tone?: Tone;
  /** Large text in the middle, for example "68%" or "$8,145". */
  center: ReactNode;
  caption?: ReactNode;
  label: string;
  info?: ReactNode;
  href?: string;
  /** The maths as gears, shown on the back of the dial while "Show the bones" is on. */
  caseback?: Caseback;
};

/**
 * Three dials. On a wide screen they sit side by side, each in its card. On a phone one is large and the others are small
 * dials beneath it; a swipe, or a tap on a small one, changes which is large. Hide amounts and privacy mode park the hands.
 */
export function DialSet({ items, size = 168, travel = false }: { items: DialItem[]; size?: number; travel?: boolean }) {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const hidden = hide || privacy;
  const [big, setBig] = useState(0);
  const x0 = useRef<number | null>(null);
  const cur = items[Math.min(big, items.length - 1)];
  const go = (n: number) => setBig(((n % items.length) + items.length) % items.length);

  return (
    <>
      <div className="hidden grid-cols-3 gap-4 md:grid">
        {items.map((it, i) => (
          // G4 (15): on the Money page the first dial is where a dial from Home lands.
          <div key={it.key} style={travel && i === 0 ? { viewTransitionName: "dial" } : undefined} className="min-w-0 [&>section]:h-full">
            <Card variant="hero" title={it.title} info={it.info} href={it.href} className="md:p-5">
              <FlippableDial item={it} size={size} hidden={hidden} className="mx-auto" />
            </Card>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:hidden">
        <div
          onTouchStart={(e) => (x0.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const d = e.changedTouches[0].clientX - (x0.current ?? e.changedTouches[0].clientX);
            x0.current = null;
            if (Math.abs(d) > 40) go(big + (d < 0 ? 1 : -1));
          }}
        >
          <Card variant="hero" title={cur.title} info={cur.info} href={cur.href}>
            <FlippableDial item={cur} size={230} hidden={hidden} className="mx-auto" />
          </Card>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {items.map((it, i) =>
            i === big ? null : (
              <button key={it.key} type="button" onClick={() => setBig(i)} aria-label={`Show ${it.title} large`} className="press rounded-[20px] border bg-surface-1 p-3">
                <p className="t-footnote mb-1 text-text-2">{it.title}</p>
                <Dial value={it.value} tick={it.tick} tone={it.tone} center={it.center} label={it.label} size={112} hidden={hidden} className="mx-auto [&_.grid]:text-[13px]" />
              </button>
            ),
          )}
        </div>
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {items.map((it, i) => (
            <span key={it.key} className={cn("size-1.5 rounded-full", i === big ? "bg-champagne" : "bg-text-3/50")} />
          ))}
        </div>
      </div>
    </>
  );
}
