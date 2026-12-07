"use client";

import { useId } from "react";

import { cn } from "@/lib/cn";

/**
 * Segmented control: track surface-2, radius 12, 44 px high.
 * The selected thumb slides between options. Two to five options. Arrow keys move the selection.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  tint,
}: {
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
  /** Colour the selected option's text, e.g. a tag colour. */
  tint?: (v: T) => string | undefined;
}) {
  const id = useId();
  const n = options.length;
  const found = options.findIndex((o) => o.value === value);
  const idx = Math.max(0, found);
  return (
    <div className={cn("flex min-h-11 items-center", className)}>
      <fieldset
        className="relative grid h-11 w-full rounded-[12px] bg-surface-2"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        <legend className="sr-only">{label}</legend>
        <span
          aria-hidden="true"
          className="absolute inset-y-[3px] left-[3px] rounded-[9px] bg-surface-3 shadow-[var(--card-highlight)] transition-transform duration-[140ms] ease-out motion-reduce:transition-none [[data-motion=off]_&]:transition-none"
          style={{ width: `calc(100% / ${n} - 6px)`, transform: `translateX(calc(${idx} * (100% + 6px)))`, opacity: found < 0 ? 0 : 1 }}
        />
        {options.map((o) => {
          const on = o.value === value;
          return (
            <label key={o.value} className="relative min-w-0">
              <input type="radio" name={id} checked={on} onChange={() => onChange(o.value)} className="peer sr-only" />
              <span
              style={on ? { color: tint?.(o.value) ?? o.color } : undefined}
              className={cn(
                "hit-44 press relative z-10 grid h-full min-w-0 cursor-pointer place-items-center rounded-[9px] px-1 text-center leading-tight break-words t-subhead font-medium transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-champagne",
                on ? "text-foreground" : "text-text-2 hover:text-foreground",
              )}
            >
              {o.label}
              </span>
            </label>
          );
        })}
      </fieldset>
    </div>
  );
}
