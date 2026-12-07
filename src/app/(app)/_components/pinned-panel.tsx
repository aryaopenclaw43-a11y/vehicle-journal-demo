"use client";

import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";

import Link from "next/link";

import { InfoButton } from "@/components/kit";
import { cn } from "@/lib/cn";
import { motionAllowed } from "@/lib/motion-pref";

export type PanelKey = "battery" | "cabin" | "odometer" | "charging" | "tires" | "money";

/**
 * One config array for every panel: which side it sits on, its top edge and its anchor on the car, both as percentages of the
 * stage box. Tune positions here. The car sways and can be turned, so an anchor marks the general area of a part only.
 * Money is not a car part: it has no anchor and gets a small champagne dot beside it instead.
 */
export const PANELS: { key: PanelKey; side: "L" | "R"; top: number; anchor: [number, number] | null }[] = [
  { key: "battery", side: "L", top: 11, anchor: [50, 71] },
  { key: "cabin", side: "L", top: 38, anchor: [47, 54] },
  { key: "odometer", side: "L", top: 65, anchor: [39, 69] },
  { key: "charging", side: "R", top: 11, anchor: [61, 62] },
  { key: "tires", side: "R", top: 38, anchor: [56, 73] },
  { key: "money", side: "R", top: 65, anchor: null },
];

const PANEL_H = 24; // percent of the stage
const LEFT_EDGE = 25; // where a left panel's callout leaves it
const RIGHT_EDGE = 75;

type PanelProps = {
  title: string;
  /** Either a page to open or a handler (the tire sheet). */
  href?: string;
  onOpen?: () => void;
  info: { title: string; text: ReactNode };
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  tone?: "warn";
};

const COVER = "after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-champagne";

/** A small glass panel. The whole panel opens its page; the "i" stays its own button on top. */
export function PinnedPanel({ title, href, onOpen, info, children, className, style, tone }: PanelProps) {
  return (
    <div
      className={cn("material press float-shadow relative flex min-w-0 flex-col rounded-[18px] px-3.5 py-2.5", tone === "warn" && "border-warn/60", className)}
      style={style}
    >
      <div className="flex items-start gap-1">
        <h3 className="t-footnote min-w-0 flex-1 truncate font-semibold text-text-2">
          {href ? (
            <Link href={href} className={COVER}>
              {title}
            </Link>
          ) : (
            <button type="button" onClick={onOpen} className={COVER}>
              {title}
            </button>
          )}
        </h3>
        <InfoButton className="relative z-10 -mt-3 -mr-3.5" title={info.title}>
          {info.text}
        </InfoButton>
      </div>
      <div className="-mt-3 min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** Desktop: the panels of one side, laid over the stage. Rendered once on each side of the car so Tab goes left, car, right. */
export function PanelSide({ side, panels }: { side: "L" | "R"; panels: Partial<Record<PanelKey, ReactNode>> }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[1] hidden lg:block" data-panel-side={side}>
      {PANELS.filter((p) => p.side === side && panels[p.key]).map((p) => (
        <div
          key={p.key}
          className="panel-float pointer-events-auto absolute flex"
          style={{ top: `${p.top}%`, height: `${PANEL_H}%`, width: "22%", [side === "L" ? "left" : "right"]: "3%" }}
        >
          <div className="flex w-full [&>*]:w-full">{panels[p.key]}</div>
        </div>
      ))}
    </div>
  );
}

/** Desktop: the thin gold lines and 5 px dots. Decorative only. */
export function PanelLines({ shown }: { shown: PanelKey[] }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] hidden lg:block">
      <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
        {PANELS.filter((p) => p.anchor && shown.includes(p.key)).map((p) => (
          <line
            key={p.key}
            x1={p.side === "L" ? LEFT_EDGE : RIGHT_EDGE}
            y1={p.top + PANEL_H / 2}
            x2={p.anchor![0]}
            y2={p.anchor![1]}
            stroke="var(--accent)"
            strokeOpacity="0.55"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {PANELS.filter((p) => shown.includes(p.key)).map((p) => {
        const [x, y] = p.anchor ?? [RIGHT_EDGE - 1.2, p.top + PANEL_H / 2];
        return <span key={p.key} className="absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-champagne" style={{ left: `${x}%`, top: `${y}%` }} />;
      })}
    </div>
  );
}

/** Phone: the same panels as a snapping strip under the car. The next one peeks in; dots show where you are. */
export function PanelStrip({ keys, panels, onActive }: { keys: PanelKey[]; panels: Partial<Record<PanelKey, ReactNode>>; onActive?: (k: PanelKey) => void }) {
  const [active, setActive] = useState(0);
  const shown = keys.filter((k) => panels[k]);

  const activeKey = shown[active] ?? shown[0];
  const reportActive = useEffectEvent((key: PanelKey) => onActive?.(key));
  useEffect(() => {
    if (activeKey) reportActive(activeKey);
  }, [activeKey]);

  return (
    <div className="lg:hidden">
      <ul
        aria-label="Car details"
        onScroll={(e) => {
          const el = e.currentTarget;
          const first = el.children[0] as HTMLElement | undefined;
          if (!first) return;
          const step = first.getBoundingClientRect().width + 12;
          setActive(Math.max(0, Math.min(shown.length - 1, Math.round(el.scrollLeft / step))));
        }}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {shown.map((k) => (
          <li key={k} className="flex min-h-[112px] w-[78%] shrink-0 snap-start [&>*]:w-full">
            {panels[k]}
          </li>
        ))}
      </ul>
      <div className="flex justify-center gap-1.5 pt-1 pb-3" aria-hidden="true">
        {shown.map((k, i) => (
          <span key={k} className={cn("size-1.5 rounded-full transition-colors", i === active ? "bg-champagne" : "bg-text-3/50")} />
        ))}
      </div>
    </div>
  );
}

/** Phone: the callout of the panel in view, drawn from the bottom of the stage up to its part. */
export function PhoneCallout({ active }: { active: PanelKey | null }) {
  const p = PANELS.find((x) => x.key === active);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] lg:hidden">
      {p?.anchor && (
        <>
          <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <line
              key={p.key}
              className="callout-line"
              x1={50}
              y1={100}
              x2={p.anchor[0]}
              y2={p.anchor[1]}
              stroke="var(--accent)"
              strokeOpacity="0.6"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
             
            />
          </svg>
          <span key={`d-${p.key}`} className="callout-dot absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-champagne" style={{ left: `${p.anchor[0]}%`, top: `${p.anchor[1]}%` }} />
        </>
      )}
    </div>
  );
}

/** Pointer parallax for the desktop panels: at most 6 px, mouse only, off with Background motion off. */
export function usePanelParallax(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !motionAllowed()) return;
      const r = el.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      el.style.setProperty("--px", String(nx));
      el.style.setProperty("--py", String(ny));
    };
    const leave = () => {
      el.style.setProperty("--px", "0");
      el.style.setProperty("--py", "0");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [ref]);
}
