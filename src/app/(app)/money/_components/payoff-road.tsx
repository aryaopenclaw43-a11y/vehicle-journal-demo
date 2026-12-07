"use client";

import { useId } from "react";
import { longDate } from "@/lib/format";
import type { PayoffMilestone } from "@/lib/motivation";

type Lump = { date: string; amount: number };

const W = 700;
const H = 330;
const BOTTOM = 306;
const TOP = 46;
const day = (d: string) => Date.parse(`${d}T12:00:00Z`);

/**
 * F2: the payoff plan as a road in perspective. Today is at the bottom and the far end is the original bank plan. A gate
 * stands across the road for every lump sum the planner schedules, a finish gate marks the planned payoff date, and a
 * fainter gate marks the original date. All the dates come from the planner; nothing is worked out here but positions.
 */
export function PayoffRoad({ endDate, bankEnd, targetDate, lumps, paidPct, onTrack, asOf, sharedEnd, comparison, milestones }: {
  endDate: string | null; bankEnd: string | null; targetDate: string | null; lumps: Lump[]; paidPct: number; onTrack: boolean;
  asOf?: string; sharedEnd?: string; comparison?: "plan" | "scenario";
  milestones?: PayoffMilestone[];
}) {
  const fill = useId();
  const now = asOf ? day(asOf) : Date.now();
  const far = Math.max(...[bankEnd, endDate, targetDate, sharedEnd].filter((d): d is string => !!d).map(day), now + 86_400_000 * 60);
  const highlight = comparison === "scenario" ? "var(--text)" : "var(--accent)";
  // Distance 0 (today) to 1 (the far end), then squeezed so the near stretch looks long, as in perspective.
  const depth = (t: number) => Math.max(0, Math.min(1, (t - now) / (far - now)));
  const yAt = (d: number) => BOTTOM - (BOTTOM - TOP) * ((1 - 1 / (1 + 4 * d)) / 0.8);
  const widthAt = (y: number) => 560 * (1 - 0.9 * ((BOTTOM - y) / (BOTTOM - TOP)));
  const cx = W / 2;
  const edge = (y: number) => [cx - widthAt(y) / 2, cx + widthAt(y) / 2] as const;
  const [bl, br] = edge(BOTTOM);
  const [tl, tr] = edge(TOP);
  const gate = (date: string, key: string, tone: "lump" | "finish" | "bank") => {
    const y = yAt(depth(day(date)));
    const [l, r] = edge(y);
    const color = tone === "bank" ? "var(--text-3)" : !comparison && tone === "finish" && onTrack ? "var(--good)" : highlight;
    return (
      <g key={key}>
        <line x1={l} x2={r} y1={y} y2={y} stroke={color} strokeWidth={tone === "finish" ? 3.5 : tone === "bank" ? 1.5 : 2} strokeOpacity={tone === "bank" ? 0.5 : 0.95} strokeDasharray={tone === "bank" ? "5 5" : undefined} strokeLinecap="round" />
        <line x1={l} x2={l} y1={y} y2={y - (tone === "finish" ? 16 : 9)} stroke={color} strokeWidth={tone === "finish" ? 3 : 1.5} strokeOpacity={tone === "bank" ? 0.5 : 0.95} />
        <line x1={r} x2={r} y1={y} y2={y - (tone === "finish" ? 16 : 9)} stroke={color} strokeWidth={tone === "finish" ? 3 : 1.5} strokeOpacity={tone === "bank" ? 0.5 : 0.95} />
      </g>
    );
  };
  const finishY = endDate ? yAt(depth(day(endDate))) : null;
  const bankY = bankEnd ? yAt(depth(day(bankEnd))) : null;
  const visibleLumps = lumps.filter((l) => day(l.date) <= far);

  return (
    <svg viewBox={comparison ? `60 10 ${W - 120} ${H - 12}` : `0 0 ${W} ${H}`} className={comparison ? "block h-auto w-full" : "mb-4 block h-auto w-full"} role="img" aria-label={comparison ? `${comparison === "plan" ? "Your plan" : "What if"} road` : `Road to zero: ${endDate ? `paid off ${longDate(endDate)}` : "no payoff date yet"}${bankEnd ? `, instead of ${longDate(bankEnd)}` : ""}, with ${lumps.length} lump ${lumps.length === 1 ? "sum" : "sums"} on the way. ${Math.round(paidPct)} percent paid so far.`}>
      <defs>
        <linearGradient id={fill} x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="var(--surface-3)" />
          <stop offset="1" stopColor="var(--surface-1)" />
        </linearGradient>
      </defs>
      {/* The road, with a dashed centre line that thins into the distance. */}
      <polygon points={`${bl},${BOTTOM} ${br},${BOTTOM} ${tr},${TOP} ${tl},${TOP}`} fill={`url(#${fill})`} stroke="var(--separator-strong)" strokeWidth="1.5" />
      {Array.from({ length: 9 }, (_, i) => {
        const a = i / 9;
        const b = (i + 0.5) / 9;
        const ya = BOTTOM - (BOTTOM - TOP) * (1 - (1 - a) ** 2);
        const yb = BOTTOM - (BOTTOM - TOP) * (1 - (1 - b) ** 2);
        return <line key={i} x1={cx} x2={cx} y1={ya} y2={yb} stroke="var(--text)" strokeOpacity={0.12 + 0.2 * (1 - a)} strokeWidth={3 * (1 - a) + 0.6} />;
      })}
      {/* The faint second road: the original pace, ending at the bank date. */}
      {bankY != null && bankEnd && (
        <>
          <polygon points={`${bl},${BOTTOM} ${br},${BOTTOM} ${edge(bankY)[1]},${bankY} ${edge(bankY)[0]},${bankY}`} fill="var(--text)" fillOpacity="0.03" />
          {gate(bankEnd, "bank", "bank")}
          {!comparison && <text x={edge(bankY)[1] + 10} y={bankY + 4} fontSize="12" fill="var(--text-3)">Bank plan · {longDate(bankEnd)}</text>}
        </>
      )}
      {visibleLumps.map((l) => gate(l.date, `lump-${l.date}`, "lump"))}
      {milestones?.map(({ percent, date }) => {
        const y = yAt(depth(day(date)));
        return <path key={percent} d={`M${cx} ${y - 6} l6 6 -6 6 -6 -6Z`} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />;
      })}
      {endDate && gate(endDate, "finish", "finish")}
      {!comparison && endDate && finishY != null && (
        <text x={edge(finishY)[0] - 10} y={finishY + 4} fontSize="13" fontWeight="600" fill="var(--text)" textAnchor="end">
          Paid off · {longDate(endDate)}
        </text>
      )}
      {/* The car: today, at the bottom of the road. */}
      <g transform={`translate(${cx} ${BOTTOM - 8})`}>
        <rect x="-16" y="-8" width="32" height="14" rx="6" fill={highlight} />
        <rect x="-9" y="-14" width="18" height="8" rx="4" fill={highlight} fillOpacity="0.7" />
        <circle cx="-9" cy="6" r="3.5" fill="var(--surface-1)" stroke="var(--text)" strokeWidth="1.5" />
        <circle cx="9" cy="6" r="3.5" fill="var(--surface-1)" stroke="var(--text)" strokeWidth="1.5" />
      </g>
      {!comparison && <text x={cx} y={H - 4} fontSize="12" textAnchor="middle" fill="var(--text-2)">
        Today · {Math.round(paidPct)}% paid
      </text>}
    </svg>
  );
}
