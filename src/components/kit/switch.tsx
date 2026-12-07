"use client";

import type { ComponentProps } from "react";

import { Switch as SwitchPrimitive } from "radix-ui";

import { cn } from "@/lib/cn";
import { feedback } from "@/lib/feedback";

/**
 * Apple-proportioned toggle: the track is 51x31 and the thumb 27, inside a real 44 px tall control. Off = surface-3, on = sage.
 * The thumb moves with a short transform. Put it inside a <Row> with its label.
 * Save immediately on change and show a quiet "Saved" toast from the caller. A flip gives a light vibration (and a tick if sounds are on).
 */
export function Switch({ className, onCheckedChange, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn("group relative inline-flex h-11 w-[59px] shrink-0 items-center justify-center rounded-full bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-40", className)}
      onCheckedChange={(v) => {
        feedback();
        onCheckedChange?.(v);
      }}
      {...props}
    >
      <span aria-hidden className="pointer-events-none absolute top-[6.5px] left-[4px] h-[31px] w-[51px] rounded-full bg-surface-3 transition-colors duration-[var(--dur-base)] group-data-[state=checked]:bg-good" />
      <SwitchPrimitive.Thumb className="pointer-events-none absolute top-[8.5px] left-[6px] block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_5px_rgb(0_0_0/0.35)] transition-transform duration-150 ease-out data-[state=checked]:translate-x-[20px] motion-reduce:transition-none [[data-motion=off]_&]:transition-none" />
    </SwitchPrimitive.Root>
  );
}
