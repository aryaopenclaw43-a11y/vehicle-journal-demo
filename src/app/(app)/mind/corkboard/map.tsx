"use client";

import Link from "next/link";
import { useRef } from "react";

type Pin = { name: string; visits: number; x: number; y: number; href: string };

export function CorkboardMap({ pins, edges }: { pins: Pin[]; edges: { from: Pin; to: Pin; count: number }[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; x: number; offset: number; moved: boolean } | null>(null);
  return <section aria-label="Places joined by recorded drives" className="grid gap-2">
    <p className="text-sm text-text-2">Pins mark frequently visited places. A string joins places with a recorded drive between them.</p>
    <div className="flex gap-2">
      <button type="button" onClick={() => stage.current?.scrollBy({ left: -220 })} className="min-h-11 rounded-lg border px-3">Pan left</button>
      <button type="button" onClick={() => stage.current?.scrollBy({ left: 220 })} className="min-h-11 rounded-lg border px-3">Pan right</button>
    </div>
    <div ref={stage} className="overflow-x-auto rounded-xl border"
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse" || event.button !== 0 || (event.target instanceof Element && event.target.closest("a"))) return;
        drag.current = { pointer: event.pointerId, x: event.clientX, offset: event.currentTarget.scrollLeft, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.pointer !== event.pointerId) return;
        start.moved ||= Math.abs(event.clientX - start.x) > 4;
        if (start.moved) event.currentTarget.scrollLeft = start.offset + start.x - event.clientX;
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <div className="relative h-[420px] w-[840px] select-none bg-[#c69a65]">
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" width="840" height="420" viewBox="0 0 840 420">
          <defs><filter id="cork-grain"><feTurbulence type="fractalNoise" baseFrequency="0.56" numOctaves="3" stitchTiles="stitch" /></filter></defs>
          <rect width="840" height="420" fill="#59371d" opacity="0.24" filter="url(#cork-grain)" />
          {edges.map(({ from, to, count }) => <line key={JSON.stringify([from.name, to.name])} x1={from.x} y1={from.y} x2={to.x} y2={to.y}
            stroke="#8a2f26" strokeWidth={Math.min(4, 1 + Math.log2(count))} opacity="0.68" />)}
        </svg>
        {pins.map((pin) => <Link key={pin.name} href={pin.href} title={pin.name}
          className="absolute z-10 flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#f8e0a5] bg-[#893e32] px-2 text-sm font-semibold text-white shadow focus:z-20"
          style={{ left: pin.x, top: pin.y }} aria-label={`${pin.name}, ${pin.visits} visits`}>{pin.visits}</Link>)}
      </div>
    </div>
    <ul className="grid gap-1 sm:grid-cols-2">{pins.map((pin) => <li key={pin.name}>
      <Link href={pin.href} className="inline-flex min-h-11 items-center text-sm text-champagne underline">{pin.name} · {pin.visits} visits</Link>
    </li>)}</ul>
  </section>;
}
