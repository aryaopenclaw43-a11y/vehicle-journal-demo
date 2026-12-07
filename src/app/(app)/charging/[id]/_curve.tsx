"use client";

import { useState } from "react";

import { gapBetween, recordingGaps } from "@/lib/replay";
import { Disclosure, EmptyState } from "@/components/kit";

type P = { t: number; kw: number | null; pct: number | null };

/** Power (line) and battery percent (line) over the session. Drag across it to read exact values above the chart. */
export function Curve({ points }: { points: P[] }) {
  const [sel, setSel] = useState(0);
  if (!points.length) return <EmptyState>TeslaMate saved no readings for this session.</EmptyState>;
  const W = 640;
  const H = 200;
  const M = { l: 44, r: 44, t: 10, b: 24 };
  const total = points[points.length - 1].t || 1;
  const gaps = recordingGaps(points.map((point) => point.t * 60));
  const kws = points.map((p) => p.kw).filter((v): v is number => v != null);
  const maxKw = Math.max(...kws, 1);
  const x = (t: number) => M.l + (t / total) * (W - M.l - M.r);
  const yk = (v: number) => M.t + (1 - v / maxKw) * (H - M.t - M.b);
  const yp = (v: number) => M.t + (1 - v / 100) * (H - M.t - M.b);
  const line = (key: "kw" | "pct", y: (v: number) => number) => points.map((p, i) => (p[key] == null ? "" : `${i && points[i - 1][key] != null && !gapBetween(gaps, points[i - 1].t * 60, p.t * 60) ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p[key] as number).toFixed(1)}`)).join("");
  const fmt = (m: number) => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
  const cur = points[Math.min(sel, points.length - 1)];
  const pick = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * total;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i;
    setSel(best);
  };
  return (
    <div>
      <div className="mb-2 min-h-[3rem]" aria-live="polite">
        <p className="t-title-1 figure">
          {cur.kw == null ? "— kW" : `${Math.round(cur.kw)} kW`} · {cur.pct == null ? "—%" : `${cur.pct}%`}
        </p>
        <p className="t-footnote text-text-2">{fmt(cur.t)} elapsed</p>
      </div>
      <label className="grid gap-1 text-sm">
        Recorded sample
        <input type="range" className="min-h-11 w-full accent-champagne" min={0} max={points.length - 1} step={1}
          value={sel} aria-valuetext={`${fmt(cur.t)} elapsed`} disabled={points.length === 1} onChange={(event) => setSel(Number(event.target.value))} />
      </label>
      {gaps.length > 0 && <p className="text-sm text-text-2">The curve breaks where samples are missing.</p>}
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" aria-label="Charging power and battery percent over the session">
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={M.l} x2={W - M.r} y1={M.t + f * (H - M.t - M.b)} y2={M.t + f * (H - M.t - M.b)} stroke="var(--separator)" />
        ))}
        <path d={line("pct", yp)} fill="none" stroke="var(--info)" strokeWidth={1.75} strokeDasharray="4 3" />
        <path d={line("kw", yk)} fill="none" stroke="var(--accent)" strokeWidth={1.75} />
        <text x={M.l - 6} y={M.t + 8} textAnchor="end" fontSize="12" fill="var(--info)">100%</text>
        <text x={M.l - 6} y={H - M.b} textAnchor="end" fontSize="12" fill="var(--info)">0%</text>
        <text x={W - M.r + 6} y={M.t + 8} fontSize="12" fill="var(--accent)">{Math.round(maxKw)} kW</text>
        <text x={W - M.r + 6} y={H - M.b} fontSize="12" fill="var(--accent)">0</text>
        <text x={M.l} y={H - 6} fontSize="12" fill="var(--text-3)">0:00</text>
        <text x={W - M.r} y={H - 6} textAnchor="end" fontSize="12" fill="var(--text-3)">{fmt(total)}</text>
        {cur && <line x1={x(cur.t)} x2={x(cur.t)} y1={M.t} y2={H - M.b} stroke="var(--text)" />}
        <rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} fill="transparent" onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), pick(e))} onPointerMove={(e) => e.buttons > 0 && pick(e)} />
      </svg>
      <ul className="t-caption mt-2 flex gap-4 text-text-2">
        <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-champagne" aria-hidden="true" />Power</li>
        <li className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-info" aria-hidden="true" />Battery</li>
      </ul>
      <Disclosure label="Show numbers" className="mt-1">
        <table className="t-subhead w-full tabular-nums">
          <thead className="t-footnote text-text-2">
            <tr className="border-b border-separator">
              <th className="py-1 text-left font-normal">Time</th>
              <th className="py-1 text-right font-normal">Power (kW)</th>
              <th className="py-1 text-right font-normal">Battery (%)</th>
            </tr>
          </thead>
          <tbody>
            {points.filter((_, i) => i % Math.max(1, Math.floor(points.length / 12)) === 0).map((p) => (
              <tr key={p.t} className="border-b border-separator">
                <td className="py-1">{fmt(p.t)}</td>
                <td className="py-1 text-right">{p.kw == null ? "–" : `${Math.round(p.kw)} kW`}</td>
                <td className="py-1 text-right">{p.pct == null ? "–" : `${p.pct}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Disclosure>
    </div>
  );
}
