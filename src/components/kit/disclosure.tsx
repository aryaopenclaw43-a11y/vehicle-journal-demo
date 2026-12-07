"use client";

import { type ReactNode, useId, useState } from "react";

import { ChevronRight } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Disclosure group for extra detail that is not an explanation. Full-width 44 px row, label left,
 * chevron right that rotates 90°. Height animates open; content fades in 80 ms later. Collapsed by default.
 */
export function Disclosure({
  label,
  children,
  defaultOpen = false,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        id={`${id}-heading`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="press flex min-h-11 w-full items-center justify-between gap-3 rounded-[12px] text-left t-body"
      >
        <span>{label}</span>
        <ChevronRight
          className={cn(
            "size-[18px] shrink-0 text-text-2 transition-transform duration-[var(--dur-base)] ease-[var(--ease-in-out)]",
            open && "rotate-90",
          )}
          aria-hidden
        />
      </button>
      <section
        id={id}
        aria-labelledby={`${id}-heading`}
        className="grid transition-[grid-template-rows] duration-[var(--dur-base)] ease-[var(--ease-in-out)]"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden" inert={!open}>
          <div
            className={cn("transition-opacity duration-[var(--dur-base)]", open ? "opacity-100 delay-75" : "opacity-0")}
          >
            {children}
          </div>
        </div>
      </section>
    </div>
  );
}
