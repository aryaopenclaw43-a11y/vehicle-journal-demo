"use client";

import { Expand, Maximize2, Minimize2, MoreHorizontal, PanelTopClose } from "lucide-react";
import { Activity, type ReactNode, useEffect, useLayoutEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { useMotionAllowed } from "@/lib/motion-pref";
import { toast } from "@/lib/toast";

type Size = "inline" | "maximized" | "minimized";
const EXPAND = "journal-workspace-expand";
export const PANEL_FULLSCREEN = "journal-panel-fullscreen";

export function WorkspacePanel({ id, title, children, className, onMinimize, suspendEffects = false }: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
  onMinimize?: () => void;
  suspendEffects?: boolean;
}) {
  const [size, setSize] = useState<Size>("inline");
  const [fullscreen, setFullscreen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const options = useRef<HTMLDetailsElement>(null);
  const previous = useRef<DOMRect | null>(null);
  const animation = useRef<Animation | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const busy = useRef(false);
  const motion = useMotionAllowed();
  const headingId = useId();

  function resize(next: Size) {
    if (next === size || !root.current) return;
    previous.current = root.current.getBoundingClientRect();
    animation.current?.cancel();
    if (next === "maximized") {
      origin.current = { x: window.scrollX, y: window.scrollY };
      window.dispatchEvent(new CustomEvent(EXPAND, { detail: root.current }));
    }
    if (next === "minimized") {
      if (document.pointerLockElement && root.current.contains(document.pointerLockElement)) document.exitPointerLock();
      onMinimize?.();
    }
    if (options.current) options.current.open = false;
    setSize(next);
  }

  useLayoutEffect(() => {
    const before = previous.current;
    const panel = root.current;
    if (!before || !panel) return;
    previous.current = null;
    if (size === "inline" && origin.current) {
      window.scrollTo({ left: origin.current.x, top: origin.current.y, behavior: "instant" });
      origin.current = null;
    }
    if (size === "minimized") panel.scrollIntoView({ block: "nearest", behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
    const after = panel.getBoundingClientRect();
    if (!motion || !after.width || !after.height) return;
    animation.current = panel.animate([
      { transformOrigin: "top left", transform: `translate(${before.x - after.x}px, ${before.y - after.y}px) scale(${before.width / after.width}, ${before.height / after.height})` },
      { transformOrigin: "top left", transform: "none" },
    ], { duration: size === "maximized" ? 220 : size === "minimized" ? 180 : 200, easing: "ease-out" });
    return () => animation.current?.cancel();
  }, [size, motion]);

  useEffect(() => {
    const restore = (event: Event) => {
      if ((event as CustomEvent).detail === root.current) return;
      if (size === "maximized") {
        animation.current?.cancel();
        setSize("inline");
      }
    };
    window.addEventListener(EXPAND, restore);
    return () => window.removeEventListener(EXPAND, restore);
  }, [size]);

  async function toggleFullscreen() {
    const panel = root.current;
    if (!panel || busy.current || size === "minimized") return;
    if (options.current) options.current.open = false;
    animation.current?.cancel();
    busy.current = true;
    try {
      if (document.fullscreenElement === panel) await document.exitFullscreen();
      else {
        if (!panel.requestFullscreen) throw new Error("Fullscreen unavailable");
        await panel.requestFullscreen();
      }
      heading.current?.focus({ preventScroll: true });
    } catch {
      if (document.fullscreenElement !== panel) {
        resize("maximized");
        toast.info("Fullscreen is unavailable. The panel has been maximized.");
      } else toast.info("Use Escape to leave fullscreen.");
    } finally {
      busy.current = false;
    }
  }

  useEffect(() => {
    const panel = root.current;
    if (!panel) return;
    const sync = () => {
      setFullscreen(document.fullscreenElement === panel);
      if (document.fullscreenElement !== panel && document.pointerLockElement && panel.contains(document.pointerLockElement)) document.exitPointerLock();
    };
    const command = () => void toggleFullscreen();
    document.addEventListener("fullscreenchange", sync);
    panel.addEventListener(PANEL_FULLSCREEN, command);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      panel.removeEventListener(PANEL_FULLSCREEN, command);
    };
  });

  async function minimize() {
    if (busy.current) return;
    if (document.fullscreenElement === root.current) {
      busy.current = true;
      try {
        await document.exitFullscreen();
      } catch {
        toast.info("Leave fullscreen before minimizing this panel.");
        return;
      } finally {
        busy.current = false;
      }
    }
    resize("minimized");
  }

  return <section ref={root} aria-labelledby={headingId} id={id} data-workspace-panel data-panel-size={size} data-focus-card
    className={cn("workspace-panel relative isolate rounded-[18px] border bg-surface-1", className)}
    onKeyDown={(event) => {
      if (event.key !== "Escape" || event.defaultPrevented || fullscreen || document.pointerLockElement) return;
      if (options.current?.open) {
        options.current.open = false;
        options.current.querySelector("summary")?.focus();
      } else if (size === "maximized") resize("inline");
      else return;
      event.preventDefault();
      event.stopPropagation();
    }}>
    <div className="workspace-header flex min-h-14 flex-wrap items-center justify-between gap-x-3 border-b px-3 py-1 md:px-4">
      <h2 ref={heading} tabIndex={-1} id={headingId} className="t-headline">{title}</h2>
      <div className="flex items-center gap-1">
        {fullscreen
          ? <button type="button" onClick={() => void toggleFullscreen()} className="workspace-action"><Minimize2 size={16} aria-hidden />Exit fullscreen</button>
          : size !== "inline"
            ? <button type="button" onClick={() => resize("inline")} className="workspace-action">Restore</button>
            : <button type="button" onClick={() => resize("maximized")} className="workspace-action hidden! md:inline-flex!"><Maximize2 size={16} aria-hidden />Maximize</button>}
        {size !== "minimized" && <details ref={options} className="relative">
          <summary className="workspace-action cursor-pointer list-none"><MoreHorizontal size={17} aria-hidden />View options</summary>
          <div className="cockpit-glass absolute right-0 top-full z-20 grid min-w-40 rounded-xl border p-1 shadow-lg">
            {!fullscreen && size === "inline" && <button type="button" className="workspace-action" onClick={() => resize("maximized")}><Maximize2 size={16} aria-hidden />Maximize</button>}
            <button type="button" className="workspace-action" onClick={() => void minimize()}><PanelTopClose size={16} aria-hidden />Minimize</button>
            <button type="button" className="workspace-action" onClick={() => void toggleFullscreen()}><Expand size={16} aria-hidden />{fullscreen ? "Exit fullscreen" : "Fullscreen"}</button>
          </div>
        </details>}
      </div>
    </div>
    <div className="workspace-body" hidden={size === "minimized"}>
      {suspendEffects ? <Activity mode={size === "minimized" ? "hidden" : "visible"}>{children}</Activity> : children}
    </div>
  </section>;
}
