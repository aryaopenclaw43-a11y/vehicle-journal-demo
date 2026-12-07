import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/cn";

export type Tone = "accent" | "good" | "warn" | "bad" | "info" | "family" | "muted";

export const TONE_TEXT: Record<Tone, string> = {
  accent: "text-champagne",
  good: "text-good",
  warn: "text-warn",
  bad: "text-bad",
  info: "text-info",
  family: "text-family",
  muted: "text-text-2",
};
export const TONE_BG: Record<Tone, string> = {
  accent: "bg-champagne",
  good: "bg-good",
  warn: "bg-warn",
  bad: "bg-bad",
  info: "bg-info",
  family: "bg-family",
  muted: "bg-text-2",
};
export const TONE_TINT: Record<Tone, string> = {
  accent: "bg-champagne/14 text-champagne",
  good: "bg-good/14 text-good",
  warn: "bg-warn/14 text-warn",
  bad: "bg-bad/14 text-bad",
  info: "bg-info/14 text-info",
  family: "bg-family/14 text-family",
  muted: "bg-text-2/14 text-text-2",
};
export const TONE_VAR: Record<Tone, string> = {
  accent: "var(--accent)",
  good: "var(--good)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  info: "var(--info)",
  family: "var(--family)",
  muted: "var(--text-2)",
};

/** Battery ring colour by level: above 20% champagne, 20 to 11% amber, 10% or less rose, sage while charging. */
export function levelTone(percent: number, charging = false): Tone {
  if (charging) return "good";
  if (percent <= 10) return "bad";
  if (percent <= 20) return "warn";
  return "accent";
}

/** Sparkline: 1.5 px line in text-2, last point marked with a 3 px dot in the semantic colour, soft 12% fill. */
export function Sparkline({
  values,
  tone = "accent",
  label,
  className,
}: {
  values: number[];
  tone?: Tone;
  label: string;
  className?: string;
}) {
  if (values.length < 2) return null;
  const W = 120;
  const H = 32;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const xy = values.map(
    (v, i) => [pad + (i / (values.length - 1)) * (W - pad * 2), pad + (1 - (v - min) / span) * (H - pad * 2)] as const,
  );
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${xy[xy.length - 1][0].toFixed(1)} ${H} L${xy[0][0].toFixed(1)} ${H} Z`;
  const [lx, ly] = xy[xy.length - 1];
  const gid = `spark-${tone}`;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cn("h-8 w-full overflow-visible", className)}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={TONE_VAR[tone]} stopOpacity="0.12" />
          <stop offset="1" stopColor={TONE_VAR[tone]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path
        d={line}
        fill="none"
        stroke="var(--text-2)"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={lx} cy={ly} r={3} fill={TONE_VAR[tone]} />
    </svg>
  );
}

/** Split bar: one bar cut into labelled parts (the stacked bar used in "i" graphics). Parts are sized by value. */
export function SplitBar({ parts, className }: { parts: { label: string; value: number; tone: Tone }[]; className?: string }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  return (
    <div className={className}>
      <div role="img" aria-label={parts.map((p) => p.label).join(", ")} className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full">
        {parts.map((p) => (
          <span key={p.label} className={TONE_BG[p.tone]} style={{ width: `${(Math.max(0, p.value) / total) * 100}%` }} />
        ))}
      </div>
      <ul className="t-caption mt-2 flex flex-wrap gap-x-4 gap-y-1 text-text-2">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("size-2 rounded-full", TONE_BG[p.tone])} />
            {p.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
