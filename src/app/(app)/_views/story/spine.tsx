"use client";

import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import type { SpineData } from "@/server/story-life";

/**
 * The Story's spine (work order 7, O1): the loan balance falling from the day it began to zero, with a marker for today. The line is the loan's scheduled balance from
 * the existing loan terms (lump sums are not drawn, so it is the plain schedule); the "paid off" figure beside it is the existing paid-off figure from the Money page.
 * Dollar amounts are hidden under Hide amounts and Privacy; the shape stays.
 */
export function SpineLine({ spine }: { spine: SpineData }) {
  const hide = useHideAmounts();
  const discreet = useDiscreet();
  const mask = hide || discreet;
  const pts = spine.points;
  if (pts.length < 2) return null;
  const W = 300;
  const H = 70;
  const t = Math.min(spine.todayIndex, pts.length - 1);
  // The earned-back line rises from the bottom as a share of the loan, placed by date along the same time axis as the balance.
  const t0 = Date.parse(`${pts[0].date}T12:00:00Z`);
  const t1 = Date.parse(`${pts[pts.length - 1].date}T12:00:00Z`);
  const ex = (d: string) => Math.max(0, Math.min(W, ((Date.parse(`${d}T12:00:00Z`) - t0) / Math.max(1, t1 - t0)) * W));
  const y = (b: number) => 4 + (1 - Math.min(1, b / spine.principal)) * (H - 8);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${ex(p.date).toFixed(1)} ${y(p.balance).toFixed(1)}`).join(" ");
  const todayX = ex(pts[t].date);
  const projected = spine.projected.length && !mask
    ? `M${todayX},${y(pts[t].balance)} ${spine.projected.map(({ date, balance, lump }) => {
      const x = ex(date);
      return `L${x},${y(balance + lump)} V${y(balance)}`;
    }).join(" ")}`
    : null;
  const ey = (v: number) => H - 4 - Math.min(1, v / spine.principal) * (H - 8);
  const earnedPts = spine.earned.filter((e) => e.total > 0);
  const earnedLine = earnedPts.length ? `M${ex(pts[0].date).toFixed(1)} ${ey(0).toFixed(1)} ` + earnedPts.map((e) => `L${ex(e.date).toFixed(1)} ${ey(e.total).toFixed(1)}`).join(" ") : null;
  const lastEarned = earnedPts[earnedPts.length - 1];
  const money = (n: number) => (mask ? "$•••" : `$${Math.round(n).toLocaleString("en-CA")}`);
  const year = (d: string) => d.slice(0, 4);
  return (
    <figure className="mx-auto grid w-full max-w-3xl gap-1 rounded-xl border bg-surface-1 p-3" aria-label="The road to zero">
      <figcaption className="t-subhead">
        The road to zero{spine.paidPct != null ? `: ${Math.round(spine.paidPct * 100)}% paid off so far` : ""}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Loan balance from ${money(spine.principal)} falling to zero by ${year(pts[pts.length - 1].date)}; today is marked`}>
        <path d={`${line} L${W} ${H - 4} L0 ${H - 4} Z`} fill="var(--accent)" opacity="0.14" />
        <path d={line} pathLength="1" className="story-spine-line" fill="none" stroke="var(--accent)" strokeWidth="2" />
        {earnedLine ? <path d={earnedLine} fill="none" stroke="var(--good)" strokeWidth="2" strokeDasharray="5 3" /> : null}
        {projected && <path d={projected} fill="none" stroke="var(--info)" strokeWidth="2" strokeDasharray="2 2" />}
        <line x1={todayX} y1="2" x2={todayX} y2={H - 2} stroke="var(--text)" strokeWidth="1" strokeDasharray="3 3" />
        <circle cx={todayX} cy={y(pts[t].balance)} r="4" fill="var(--text)" />
      </svg>
      <p className="t-footnote flex justify-between text-text-2" data-private>
        <span>
          {year(pts[0].date)} · {money(spine.principal)}
        </span>
        <span>today · {money(pts[t].balance)} scheduled</span>
        <span>{year(pts[pts.length - 1].date)} · $0</span>
      </p>
      {lastEarned ? (
        <p className="t-footnote text-text-2" data-private>
          <span className="text-[var(--good)]">Dashed green:</span> earned back so far, the Uber payoff share plus estimated gas saved, added up month by month ({money(lastEarned.total)}). It rises from the bottom as a share of the loan.
        </p>
      ) : null}
      <p className="t-footnote text-text-3">The solid line follows the original loan schedule. {projected && "The dotted line follows the planner’s estimate, with a step at each projected lump sum."}</p>
    </figure>
  );
}
