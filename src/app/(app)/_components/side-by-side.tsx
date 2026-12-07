"use client";

import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Columns2 } from "lucide-react";
import { Sheet } from "@/components/kit";
import { useDiscreet } from "@/lib/motion-pref";

export const OPEN_BESIDE = "journal-open-beside";
const screen = "(min-width: 1280px)";
const pages = [
  { title: "Today", path: "/?view=today" },
  { title: "Drives", path: "/drives" },
  { title: "Map", path: "/?view=map" },
  { title: "Charging", path: "/charging" },
  { title: "Energy", path: "/car/energy" },
  { title: "Battery health", path: "/battery" },
  { title: "Money", path: "/money" },
  { title: "Garage", path: "/?view=garage" },
];

function subscribe(listener: () => void) {
  const media = window.matchMedia(screen);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

const canSplit = () => window === window.top && window.matchMedia(screen).matches;
const serverSnapshot = () => false;

export function useCanOpenBeside() {
  const wide = useSyncExternalStore(subscribe, canSplit, serverSnapshot);
  const discreet = useDiscreet();
  return wide && !discreet;
}

export function OpenBesideButton() {
  const available = useCanOpenBeside();
  if (!available) return null;
  return <button type="button" aria-label="Open beside" title="Open beside"
    onClick={() => window.dispatchEvent(new Event(OPEN_BESIDE))}
    className="press grid size-11 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3">
    <Columns2 className="size-5" aria-hidden="true" />
  </button>;
}

const clamp = (value: number) => Math.min(65, Math.max(35, value));

export function SideBySide({ children }: { children: ReactNode }) {
  const available = useCanOpenBeside();
  const [picking, setPicking] = useState(false);
  const [page, setPage] = useState<(typeof pages)[number] | null>(null);
  const [ratio, setRatio] = useState(50);
  const container = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const active = available && page !== null;

  useEffect(() => {
    if (!available) return;
    const show = () => setPicking(true);
    window.addEventListener(OPEN_BESIDE, show);
    return () => window.removeEventListener(OPEN_BESIDE, show);
  }, [available]);

  useEffect(() => {
    if (!active && returnFocus.current) {
      returnFocus.current = false;
      document.querySelector<HTMLButtonElement>('button[aria-label="Open beside"]')?.focus();
    }
  }, [active]);

  return <>
    <div ref={container} className={active
      ? "grid h-[calc(100dvh-7rem)] min-h-80 min-w-0 gap-0 overflow-hidden"
      : "contents"}
      style={active ? { gridTemplateColumns: `minmax(0,${ratio}fr) 12px minmax(0,${100 - ratio}fr)` } : undefined}>
      <div className={active ? "min-w-0 overflow-auto overscroll-contain" : "contents"}>{children}</div>
      {active && <hr tabIndex={0} aria-label="Resize Journal panes" aria-orientation="vertical"
        aria-valuemin={35} aria-valuemax={65} aria-valuenow={ratio} aria-controls="journal-beside"
        className="m-0 h-full w-full touch-none cursor-col-resize border-0 border-x border-separator bg-surface-2 hover:bg-surface-3 focus-visible:outline-2"
        onPointerDown={(event) => {
          if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const bounds = container.current?.getBoundingClientRect();
          if (bounds?.width) setRatio(clamp(Math.round((event.clientX - bounds.left) * 100 / bounds.width)));
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const shift = event.key === "ArrowLeft" ? -5 : 5;
          setRatio((value) => clamp(value + shift));
        }} />}
      {active && <section id="journal-beside" aria-label="Second Journal pane" className="flex min-h-0 min-w-0 flex-col bg-surface-1">
        <div className="flex items-center justify-end gap-2 border-b px-2">
          <button type="button" onClick={() => setPicking(true)} className="min-h-11 px-2">Choose page</button>
          <button ref={close} type="button" onClick={() => {
            returnFocus.current = true;
            setPage(null);
          }} className="min-h-11 px-2">Close pane</button>
        </div>
        <iframe key={page.path} title="Second Journal page" src={page.path} className="min-h-0 w-full flex-1 border-0" />
      </section>}
    </div>
    {available && <Sheet open={picking} onOpenChange={setPicking} title="Open beside"
      onCloseAutoFocus={(event) => {
        if (!close.current) return;
        event.preventDefault();
        close.current.focus();
      }}>
      <div className="grid grid-cols-2 gap-2">
        {pages.map((item) => <button key={item.path} type="button" className="min-h-11 rounded-xl border px-3 hover:bg-surface-2"
          onClick={() => {
            setPage(item);
            setPicking(false);
          }}>{item.title}</button>)}
      </div>
    </Sheet>}
  </>;
}
