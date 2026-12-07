"use client";

import { type ReactNode, useEffect, useEffectEvent, useRef } from "react";

import { Sheet } from "@/components/kit";
import { useIsMobile } from "@/hooks/use-mobile";

/**
 * The panel that opens when something in a view is tapped: a bottom sheet on a phone, a glass panel beside the picture on
 * desktop. The content is always real text from real data, or an honest "The car does not report this".
 */
export function DetailDrawer({ open, onOpenChange, title, children, side = "right" }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode; side?: "left" | "right" }) {
  const mobile = useIsMobile();
  const panel = useRef<HTMLElement>(null);
  const close = useEffectEvent(() => onOpenChange(false));
  useEffect(() => {
    if (!open || mobile) return;
    const opener = document.activeElement;
    // Focus the panel, not Close: an immediate Enter after opening must not dismiss it.
    panel.current?.focus();
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        close();
      }
    };
    // Close the drawer before the Home view dial handles Escape.
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      window.removeEventListener("keydown", handleEscape, true);
      if (opener instanceof HTMLElement || opener instanceof SVGElement) opener.focus();
    };
  }, [open, mobile]);

  if (!open) return null;
  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange} title={title} hideClose>
        <button type="button" onClick={() => onOpenChange(false)} className="press mb-2 min-h-11 rounded-full border px-3 text-sm">
          Close details
        </button>
        {children}
      </Sheet>
    );
  }
  return (
    <aside ref={panel} tabIndex={-1} aria-label={title} data-inspector className={`cockpit-glass absolute top-3 bottom-3 z-20 w-[22rem] max-w-[40%] overflow-y-auto rounded-[20px] p-4 ${side === "left" ? "left-3" : "right-3"}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="t-headline">{title}</h2>
        <button type="button" aria-label="Close details" onClick={() => onOpenChange(false)} className="press grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-3">
          ✕
        </button>
      </div>
      {children}
    </aside>
  );
}
