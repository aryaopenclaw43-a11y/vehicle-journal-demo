"use client";

import { useState } from "react";

import { Sheet } from "@/components/kit";
import { cn } from "@/lib/cn";

import { useFeed } from "./feed-status";

/**
 * One chip, driven by the same source as the banner (feed-status.tsx), so they always agree:
 * "Live" when data is arriving, "Saved data" when the car is asleep or out of reach or the feed is down.
 */
export function StatusChip({ className, dotOnly }: { className?: string; dotOnly?: boolean }) {
  const feed = useFeed();
  const [open, setOpen] = useState(false);
  const tone = feed.kind === "live" ? "good" : feed.kind === "saved" && feed.why === "feed" ? "warn" : "calm";
  const chip = { text: feed.chip, tone, breathe: feed.kind === "live" };

  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "size-2 shrink-0 rounded-full",
          chip.tone === "good" ? "bg-good" : chip.tone === "warn" ? "bg-warn" : "bg-text-3",
          chip.breathe && "animate-[breathe_2.4s_ease-in-out_infinite]",
        )}
      />
      <span className={cn("truncate", dotOnly && "max-md:sr-only")}>{chip.text}</span>
    </>
  );
  const cls = cn(
    "t-caption inline-flex min-h-8 max-w-full items-center gap-2 rounded-full border bg-surface-2/70 px-3 whitespace-nowrap",
    chip.tone === "warn" && "bg-warn/14 text-warn",
    chip.tone === "good" && "text-foreground",
    chip.tone === "calm" && "text-text-2",
    className,
  );
  // Phone: the long "saved data" sentence lives behind the chip, so it no longer takes two lines on every page.
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${chip.text}. Tap for details`} className={cn(cls, "press min-h-11 md:hidden")}>
        {body}
      </button>
      <output aria-live="polite" className={cn(cls, "max-md:hidden")}>
        {body}
      </output>
      <Sheet open={open} onOpenChange={setOpen} title={chip.text}>
        <p className="t-body text-text-2">
          {feed.kind === "saved" ? `${feed.text}${feed.text.endsWith(".") ? "" : "."} ${feed.reason}` : feed.kind === "live" ? "Data is arriving from the car right now." : "Connecting to the car."}
        </p>
      </Sheet>
    </>
  );
}
