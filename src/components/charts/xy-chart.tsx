"use client";

import { useRef, useState } from "react";

import { useChartWidth } from "./use-width";

// A scatter-and-line chart in the same style as ColumnChart: a value header, horizontal grid lines, and selection by
// tap, drag (scrub) or the arrow keys. Dots are the readings; lines are fitted or forecast values.

export type XYPoint = { x: number; y: number; note?: string };
export type XYLine = { name: string; points: { x: number; y: number }[]; dashed?: boolean; color?: string };

/** Formats are named, not passed as functions, so server pages can use this chart. */
export type Fmt = "km" | "pct" | "temp" | "whkm";
const FORMATS: Record<Fmt, (v: number) => string> = {
  km: (v) => `${Math.round(v).toLocaleString("en-CA")} km`,
  pct: (v) => `${v.toFixed(v % 1 ? 1 : 0)}%`,
  temp: (v) => `${Math.round(v)} °C`.replace("-", "−"),
  whkm: (v) => `${Math.round(v)} Wh/km`,
};

/** Axis labels drop the unit (the value above the chart says it), so a number never runs off the left edge. */
const AXIS: Record<Fmt, (v: number) => string> = {
  km: (v) => Math.round(v).toLocaleString("en-CA"),
  pct: (v) => `${v.toFixed(v % 1 ? 1 : 0)}%`,
  temp: (v) => `${Math.round(v)}\u00b0`.replace("-", "\u2212"),
  whkm: (v) => String(Math.round(v)),
};

const H = 240;
const M = { top: 14, right: 16, bottom: 34, left: 52 };

export function XYChart({
  points,
  lines = [],
  xDomain,
  yDomain,
  xFormat,
  yFormat,
  xTicks,
  yTicks,
  label,
  dotColor = "var(--info)",
  headerFallback,
}: {
  points: XYPoint[];
  lines?: XYLine[];
  xDomain: [number, number];
  yDomain: [number, number];
  xFormat: Fmt;
  yFormat: Fmt;
  xTicks: number[];
  yTicks: number[];
  label: string;
  dotColor?: string;
  headerFallback?: { value: string; caption: string };
}) {
  const xf = FORMATS[xFormat];
  const yf = FORMATS[yFormat];
  const xa = AXIS[xFormat];
  const ya = AXIS[yFormat];
  const [sel, setSel] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const W = useChartWidth(wrap);
  const px = (v: number) => M.left + ((v - xDomain[0]) / (xDomain[1] - xDomain[0] || 1)) * (W - M.left - M.right);
  const py = (v: number) => M.top + ((yDomain[1] - v) / (yDomain[1] - yDomain[0] || 1)) * (H - M.top - M.bottom);
  const order = points.map((_, i) => i).sort((a, b) => points[a].x - points[b].x);
  const chosen = sel != null ? points[sel] : null;

  const pick = (clientX: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !points.length) return;
    const x = ((clientX - r.left) / r.width) * W;
    let best = 0;
    let d = Infinity;
    points.forEach((p, i) => {
      const dd = Math.abs(px(p.x) - x);
      if (dd < d) {
        d = dd;
        best = i;
      }
    });
    setSel(best);
  };
  return (
    <div ref={wrap}>
      <div className="mb-1 min-h-[2.75rem]" aria-live="polite">
        {chosen ? (
          <>
            <p className="t-title-2 figure">{yf(chosen.y)}</p>
            <p className="t-footnote text-text-2">
              {xf(chosen.x)}
              {chosen.note ? ` · ${chosen.note}` : ""}
            </p>
          </>
        ) : headerFallback ? (
          <>
            <p className="t-title-2 figure">{headerFallback.value}</p>
            <p className="t-footnote text-text-2">{headerFallback.caption}</p>
          </>
        ) : (
          <p className="t-footnote text-text-2">Touch or drag along the chart, or use the arrow keys, to read a dot.</p>
        )}
      </div>
      <input type="range" className="sr-only" aria-label={`Browse ${label} values`} min={0} max={order.length - 1}
        value={sel == null ? 0 : Math.max(0, order.indexOf(sel))}
        aria-valuetext={chosen ? `${xf(chosen.x)}: ${yf(chosen.y)}` : undefined}
        onFocus={() => setSel((current) => current ?? order[0])} onBlur={() => setSel(null)}
        onChange={(event) => setSel(order[event.currentTarget.valueAsNumber])} />
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full touch-pan-y rounded-lg outline-none "
        role="img"
        aria-label={label}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerMove={(e) => e.buttons > 0 || e.pointerType === "mouse" ? pick(e.clientX) : undefined}
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={py(t)} y2={py(t)} stroke="var(--separator)" />
            <text x={M.left - 8} y={py(t) + 4} textAnchor="end" fontSize="12" fontWeight="500" fill="var(--text-3)">
              {ya(t)}
            </text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={t} x={px(t)} y={H - 10} textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"} fontSize="12" fontWeight="500" fill="var(--text-3)">
            {xa(t)}
          </text>
        ))}
        {/* H2 (17): watch-face ticks along the base, every fifth one longer. */}
        {Array.from({ length: 41 }, (_, i) => {
          const x = M.left + ((W - M.left - M.right) * i) / 40;
          const y0 = py(yDomain[0]);
          return <line key={`tick-${i}`} x1={x} x2={x} y1={y0} y2={y0 + (i % 5 === 0 ? 7 : 3.5)} stroke="var(--text-3)" strokeOpacity={i % 5 === 0 ? 0.7 : 0.4} />;
        })}
        {lines.map((l) => (
          <polyline
            key={l.name}
            pathLength={l.dashed ? undefined : 1}
            className={l.dashed ? undefined : "chart-line"}
            points={l.points.map((p) => `${px(p.x)},${py(Math.min(yDomain[1], Math.max(yDomain[0], p.y)))}`).join(" ")}
            fill="none"
            stroke={l.color ?? "var(--text-2)"}
            strokeWidth={2}
            strokeDasharray={l.dashed ? "5 5" : undefined}
            strokeLinecap="round"
          />
        ))}
        {points.map((p, i) => (
          <circle
            key={`${p.x}-${p.y}-${i}`}
            cx={px(p.x)}
            cy={py(Math.min(yDomain[1], Math.max(yDomain[0], p.y)))}
            r={sel === i ? 7 : 4.5}
            fill={dotColor}
            fillOpacity={sel == null || sel === i ? 0.9 : 0.35}
            stroke="var(--surface-1)"
            strokeWidth={1.5}
          />
        ))}
      </svg>
      <ul className="sr-only">
        {points.slice(0, 200).map((p, i) => (
          <li key={i}>{`${xf(p.x)}: ${yf(p.y)}`}</li>
        ))}
      </ul>
    </div>
  );
}
