import type { ComponentProps } from "react";

import { Slot } from "radix-ui";

import { cn } from "@/lib/cn";

const VARIANTS = {
  primary: "bg-champagne text-on-accent hover:brightness-105",
  secondary: "bg-surface-2 text-foreground hover:bg-surface-3",
  plain: "text-champagne hover:bg-champagne/10",
  destructive: "text-bad hover:bg-bad/10",
} as const;

export type BtnVariant = keyof typeof VARIANTS;

/** Kit button: 44 px high, radius 12, weight 600. One primary per card at most. */
export function Btn({
  variant = "secondary",
  asChild,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: BtnVariant; asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      type={asChild ? undefined : type}
      className={cn(
        "press inline-flex min-h-11 select-none items-center justify-center gap-2 whitespace-nowrap rounded-[12px] px-4 font-semibold t-headline [&_svg]:size-[18px] [&_svg]:shrink-0",
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
