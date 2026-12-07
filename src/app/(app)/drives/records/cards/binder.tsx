"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useHideAmounts, useMotionAllowed, useTilt } from "@/lib/motion-pref";

export type CollectorCard = {
  id: string;
  title: string;
  headline: string;
  detail: string;
  day: string;
  art: number;
  href?: string;
};

function Card({ card }: { card: CollectorCard }) {
  const [back, setBack] = useState(false);
  const motion = useMotionAllowed();
  return (
    <li className="min-w-0">
      <button type="button" aria-label={`${card.title}, ${back ? "show front" : "show details"}`}
        className="relative isolate grid min-h-56 w-full content-start gap-2 overflow-hidden rounded-2xl border bg-surface-1 p-4 text-left focus-visible:outline-2 focus-visible:outline-champagne"
        aria-pressed={back} onClick={() => setBack(!back)}
        onPointerMove={(event) => {
          if (!motion || event.pointerType === "touch") return;
          const bounds = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty("--foil-x", `${100 * (event.clientX - bounds.left) / bounds.width}%`);
          event.currentTarget.style.setProperty("--foil-y", `${100 * (event.clientY - bounds.top) / bounds.height}%`);
          event.currentTarget.dataset.pointing = "";
        }}
        onPointerLeave={(event) => { delete event.currentTarget.dataset.pointing; }}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-30" style={{
          background: motion ? "radial-gradient(ellipse at var(--foil-x, 35%) var(--foil-y, 30%), #cba6f180, transparent 55%), repeating-linear-gradient(120deg, #8bdce747 0%, #f6d27947 12%, #dc9fc84a 22%, transparent 34%)"
            : "linear-gradient(130deg, #8bdce747, #f6d27947, #dc9fc84a)",
        }} />
        <span className="font-semibold">{card.title}</span>
        {back ? <span className="text-sm text-text-2">{card.day}{card.detail && ` · ${card.detail}`}</span> : (
          <>
            {/* biome-ignore lint/performance/noImgElement: existing same-origin medal cut-out */}
            <img src={`/views/garage/awards/award-${String(card.art).padStart(2, "0")}-160.webp`} alt="" width="72" height="72" loading="lazy" className="mx-auto h-[72px] w-[72px] object-contain" />
            <span className="t-serif text-xl">{card.headline}</span>
          </>
        )}
        <span className="text-xs text-text-2">{back ? "Show front" : "Flip card"}</span>
      </button>
      {card.href && <Link href={card.href} className="inline-flex min-h-11 items-center text-sm text-champagne underline">Open record</Link>}
    </li>
  );
}

export function CardBinder({ cards }: { cards: CollectorCard[] }) {
  const list = useRef<HTMLUListElement>(null);
  const motion = useMotionAllowed();
  const tilt = useTilt();
  const hide = useHideAmounts();
  useEffect(() => {
    if (!motion || !tilt) return;
    function move(event: DeviceOrientationEvent) {
      if (event.beta == null || event.gamma == null) return;
      for (const button of list.current?.querySelectorAll<HTMLButtonElement>("button:not([data-pointing])") ?? []) {
        button.style.setProperty("--foil-x", `${50 + Math.max(-35, Math.min(35, event.gamma))}%`);
        button.style.setProperty("--foil-y", `${50 + Math.max(-35, Math.min(35, event.beta - 45))}%`);
      }
    }
    window.addEventListener("deviceorientation", move);
    return () => window.removeEventListener("deviceorientation", move);
  }, [motion, tilt]);
  const cash = (value: string) => hide ? value.replace(/\$\s?[\d,]+(?:\.\d+)?/g, "$•••") : value;
  return cards.length ? <ul ref={list} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {cards.map((card) => <Card key={card.id} card={{ ...card, title: cash(card.title), headline: cash(card.headline), detail: cash(card.detail) }} />)}
  </ul> : <p className="text-text-2">Drive records and earned medals will appear here as they are recorded.</p>;
}
