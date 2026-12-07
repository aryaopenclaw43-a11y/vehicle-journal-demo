import type { ReactNode } from "react";

import Link from "next/link";

import { ChevronRight } from "lucide-react";

import { CountUp } from "@/components/motion/count-up";

import { cn } from "@/lib/cn";

import { ProgressBar } from "./anim-gauges";
import { Sparkline, TONE_TEXT, type Tone } from "./gauges";

/**
 * Stat tile: label (subhead, text-2) top left, "i" top right, value (title-1) with its unit,
 * a one-line note (footnote), and an optional sparkline or progress bar along the bottom.
 * Numbers are pearl by default; pass `tone` only when the number is a verdict.
 */
export function Stat({
  label,
  value,
  unit,
  note,
  info,
  href,
  tone,
  spark,
  progress,
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
  info?: ReactNode;
  href?: string;
  tone?: Tone;
  spark?: number[];
  progress?: { value: number; tone?: Tone; milestones?: { at: number; label?: string }[] };
  className?: string;
}) {
  return (
    <div
      className={cn(
        "fx relative flex min-w-0 flex-col rounded-[20px] border bg-surface-1 p-4 shadow-[var(--card-highlight)]",
        href && "press lift hover:bg-surface-2",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <p className="t-label min-h-5 text-[0.8125rem]">
          {href ? (
            <Link href={href} className="-my-3 inline-flex min-h-11 min-w-11 items-center after:absolute after:inset-0 after:rounded-[inherit] after:content-['']">
              {label}
            </Link>
          ) : (
            label
          )}
        </p>
        <div className="relative z-10 -mt-3 -mr-3 flex items-center">
          {info}
          {href && !info && <ChevronRight className="chev mr-3 size-[18px] text-text-3" strokeWidth={1.75} aria-hidden />}
        </div>
      </div>
      <p className={cn("figure t-title-1 mt-1 truncate", tone && TONE_TEXT[tone])}>
        {typeof value === "string" ? <CountUp>{value}</CountUp> : value}
        {unit && <span className="unit ml-1">{unit}</span>}
      </p>
      {note && <p className="t-footnote mt-1 text-text-2">{note}</p>}
      {progress && (
        <ProgressBar
          className="mt-3"
          value={progress.value}
          tone={progress.tone}
          milestones={progress.milestones}
          label={label}
        />
      )}
      {spark && <Sparkline className="mt-3" values={spark} tone={tone} label={`${label} trend`} />}
    </div>
  );
}
