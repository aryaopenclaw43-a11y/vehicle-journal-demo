"use client";

import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";

/** One tappable shape over a picture, traced by hand in the picture's own pixel coordinates. */
export type Hotspot = {
  id: string;
  /** Real text, spoken and shown on focus. Never text inside an image. */
  label: string;
  /** An SVG path (`d`) in the picture's coordinates. */
  d: string;
  /** A thick line along a path instead of a filled area (for light strips and wires). */
  stroke?: number;
};

/**
 * An SVG laid over a picture of a known size. Each hot-spot is a keyboard-reachable button with a focus ring, a spoken
 * label, and hover and selected states. The picture and the shapes scale together because both use the same viewBox.
 */
export function HotspotLayer({ width, height, spots, selected, onSelect, className }: { width: number; height: number; spots: Hotspot[]; selected: string | null; onSelect: (id: string) => void; className?: string }) {
  const uid = useId();
  // PinLabel (work order 7, B1): the shape under the pointer or keyboard focus (or the open one) gets a visible label pinned to it with a short leader line,
  // so a picture never needs a legend. The label is the same real text the shape speaks.
  const [active, setActive] = useState<string | null>(null);
  const root = useRef<SVGSVGElement>(null);
  const [pin, setPin] = useState<{ x: number; y: number; w: number; text: string } | null>(null);
  const shown = active ?? selected;
  useEffect(() => {
    const spot = spots.find((x) => x.id === shown);
    const el = root.current?.querySelector<SVGPathElement>(`[data-spot="${uid}-${shown}"]`);
    if (!spot || !el) {
      setPin(null);
      return;
    }
    const bb = el.getBBox();
    const text = spot.label.split(":")[0];
    const fs = Math.max(14, width / 40);
    setPin({ x: bb.x + bb.width / 2, y: bb.y, w: Math.min(width - 16, text.length * fs * 0.6 + fs * 1.6), text });
  }, [shown, spots, uid, width]);
  const key = (e: KeyboardEvent, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(id);
    }
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: SVG is the labelled container for its path buttons
    <svg ref={root} viewBox={`0 0 ${width} ${height}`} className={cn("absolute inset-0 size-full max-md:[@media(pointer:coarse)]:hidden", className)} role="group" aria-label="Tap a part for details">
      {spots.map((s) => {
        const on = selected === s.id;
        return (
          // biome-ignore lint/a11y/useSemanticElements: an SVG shape cannot be a <button>; role and key handling are set
          <path
            key={s.id}
            d={s.d}
            role="button"
            tabIndex={0}
            aria-label={s.label}
            aria-pressed={on}
            data-spot={`${uid}-${s.id}`}
            onClick={() => onSelect(s.id)}
            onPointerEnter={() => setActive(s.id)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(s.id)}
            onBlur={() => setActive(null)}
            onKeyDown={(e) => key(e, s.id)}
            className={cn("cursor-pointer outline-none transition-[fill,stroke,opacity] duration-[var(--dur-base)] [[data-motion=off]_&]:transition-none", s.stroke ? "fill-none" : on ? "fill-champagne/25" : "fill-transparent hover:fill-champagne/15 focus-visible:fill-champagne/20", on ? "stroke-champagne" : "stroke-transparent hover:stroke-champagne/70 focus-visible:stroke-champagne")}
            strokeWidth={s.stroke ?? 3}
            strokeLinejoin="round"
            strokeLinecap="round"
            pointerEvents="all"
          >
            <title>{s.label}</title>
          </path>
        );
      })}
      {pin ? (
        (() => {
          const fs = Math.max(14, width / 40);
          const h = fs * 1.9;
          const rx = Math.max(8, Math.min(width - pin.w - 8, pin.x - pin.w / 2));
          const ry = Math.max(2, pin.y - h - fs * 0.9);
          return (
            // biome-ignore lint/a11y/noAriaHiddenOnFocusable: the label duplicates button text and has no focus or pointer interaction
            <g pointerEvents="none" aria-hidden="true">
              <line x1={pin.x} y1={pin.y} x2={pin.x} y2={ry + h} stroke="#d9bf8c" strokeWidth={Math.max(2, fs / 9)} />
              <rect x={rx} y={ry} width={pin.w} height={h} rx={h / 2} fill="rgba(0,0,0,0.8)" stroke="#d9bf8c" strokeWidth={Math.max(1.5, fs / 12)} />
              <text x={rx + pin.w / 2} y={ry + h / 2 + fs * 0.35} textAnchor="middle" fontSize={fs} fill="#ffffff" fontFamily="system-ui, sans-serif">
                {pin.text}
              </text>
            </g>
          );
        })()
      ) : null}
    </svg>
  );
}
