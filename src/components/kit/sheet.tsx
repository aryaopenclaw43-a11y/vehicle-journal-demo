"use client";

import { type ReactNode, useRef, useState } from "react";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";

import { cn } from "@/lib/cn";

const motionGuard = "[[data-motion=off]_&]:animate-none! motion-reduce:animate-none!";

/**
 * Bottom sheet on a phone (radius 28 top corners, drag handle, swipe down to close),
 * small centred dialog on desktop. Material background, 40% scrim. Escape and outside tap close it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  hideTitle,
  children,
  className,
  onCloseAutoFocus,
  placement = "auto",
  hideClose = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  hideTitle?: boolean;
  children: ReactNode;
  className?: string;
  placement?: "auto" | "directory";
  hideClose?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const opener = useRef<HTMLElement | SVGElement | null>(null);

  function down(e: React.PointerEvent) {
    start.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (start.current == null) return;
    setDy(Math.max(0, e.clientY - start.current));
  }
  function up() {
    if (start.current == null) return;
    start.current = null;
    if (dy > 90) onOpenChange(false);
    setDy(0);
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal container={typeof document !== "undefined" && document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : undefined}>
        <Dialog.Overlay className={cn(
          "fixed inset-0 z-50 bg-[var(--scrim)] data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          motionGuard,
        )} />
        <Dialog.Content
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            opener.current = active instanceof HTMLElement || active instanceof SVGElement ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            if (onCloseAutoFocus) {
              onCloseAutoFocus(event);
            } else if (opener.current?.isConnected) {
              event.preventDefault();
              opener.current.focus({ preventScroll: true });
            }
          }}
          aria-describedby={undefined}
          style={dy ? { transform: `translateY(${dy}px)`, transition: "none" } : { transition: "transform var(--dur-slow) var(--ease-out)" }}
          className={cn(
            "cockpit-glass float-shadow fixed z-50 flex max-h-[min(88dvh,calc(100dvh_-_env(safe-area-inset-top)_-_12px))] flex-col outline-none",
            "inset-x-0 bottom-0 rounded-t-[28px] border-b-0",
            "md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[440px] md:max-w-[calc(100vw-32px)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[28px] md:border-b",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            "data-[state=open]:slide-in-from-bottom-16 data-[state=closed]:slide-out-to-bottom-16 md:data-[state=open]:slide-in-from-bottom-0 md:data-[state=open]:zoom-in-95 md:data-[state=closed]:zoom-out-95",
            placement === "directory" && "inset-y-0 bottom-0 h-dvh max-h-dvh rounded-none duration-200 [--tw-enter-translate-y:0] [--tw-exit-translate-y:0] data-[state=open]:slide-in-from-left-full data-[state=closed]:slide-out-to-left-full md:left-0 md:top-0 md:w-[420px] md:max-w-full md:translate-x-0 md:translate-y-0 md:rounded-none md:data-[state=open]:zoom-in-100 md:data-[state=closed]:zoom-out-100",
            motionGuard,
            className,
          )}
        >
          {placement !== "directory" && <div
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="flex h-6 shrink-0 cursor-grab touch-none items-end justify-center pb-1 md:hidden"
            aria-hidden="true"
          >
            <span className="h-1 w-9 rounded-full bg-text-3/60" />
          </div>}
          <div className={cn("relative shrink-0", !hideClose && "min-h-12")}><Dialog.Title className={hideTitle ? "sr-only" : "t-headline px-5 pt-2 pb-1 pr-16 md:pt-5"}>{title}</Dialog.Title>
          {!hideClose && <Dialog.Close aria-label={`Close ${title}`} className="absolute right-2 top-0 grid size-11 place-items-center rounded-xl hover:bg-surface-2">
            <X size={20} aria-hidden />
          </Dialog.Close>}</div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-[calc(20px_+_env(safe-area-inset-bottom))] md:pb-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
