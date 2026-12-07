"use client";

import { useId, useRef, useState } from "react";

import { useChartWidth } from "./use-width";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";

// One chart style everywhere (design report 4.11): columns with 4 px rounded tops, other columns dim to 40% while one is
// selected, horizontal grid lines, an optional dashed average line labelled at the right edge, and a value header above
// the plot. Select by tap, drag (scrub) or the arrow keys, not by hover alone. Bands with too little data are hatched.

export type Series = { name: string; color: string };
export type Category = { label: string; /** A time bookmark that falls in this slot: its note. Drawn as a small flag; hidden in Privacy and Demo. */ flag?: string; values: (number | null)[]; detail?: string[]; rough?: boolean; /** Part of this slot has no recorded data (a known gap). Shaded behind the columns. */ gap?: boolean; previous?: number | null };

const H = 220;
const MARGIN = { top: 12, right: 12, bottom: 30, left: 40 };

function niceMax(v: number) {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((m) => m >= v) ?? v;
}

/** Column with a 4px rounded top, square at the baseline. */
function column(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

export function ColumnChart({
  categories,
  series,
  unit,
  reference,
  average,
  headerFallback,
  decimals = 0,
  label,
  roughNote = "Rough: fewer than 5 drives",
  ghostLabel,
}: {
  categories: Category[];
  series: Series[];
  unit: string;
  /** Solid reference line with a label at the right edge. */
  reference?: { value: number; label: string };
  /** Dashed average line, labelled at the right edge, and shown in the header when nothing is selected. */
  average?: number;
  /** Header text when nothing is selected and there is no average. */
  headerFallback?: { value: string; caption: string };
  decimals?: number;
  label: string;
  roughNote?: string;
  ghostLabel?: string;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const box = useRef<SVGRectElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const W = useChartWidth(wrap);
  const discreet = useDiscreet();
  const hideAmounts = useHideAmounts();
  const ghost = ghostLabel && !discreet && !(unit === "$" && hideAmounts);
  const flagsOn = !discreet && categories.some((c) => c.flag);
  // Room on the right for the line labels, so they never sit on a column.
  const labelled = reference ?? (average != null ? { value: average, label: "avg" } : undefined);
  const M = { ...MARGIN, right: labelled ? 68 : MARGIN.right };
  const format = (v: number) => v.toLocaleString("en-CA", { maximumFractionDigits: decimals });
  const id = useId();
  const all = categories.flatMap((c) => c.values.filter((v): v is number => v != null));
  const prior = ghost ? categories.flatMap((c) => c.previous == null ? [] : [c.previous]) : [];
  const max = niceMax(Math.max(...all, ...prior, reference?.value ?? 0, average ?? 0, 1) * 1.08);
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const slot = plotW / Math.max(categories.length, 1);
  const barW = Math.max(2, Math.min(28, (slot * 0.72 - 2 * (series.length - 1)) / series.length));
  const groupW = barW * series.length + 2 * (series.length - 1);
  const y = (v: number) => M.top + plotH - (v / max) * plotH;
  const step = Math.max(1, Math.ceil(categories.length / Math.max(3, Math.floor(plotW / 54))));

  function at(clientX: number) {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    const i = Math.floor(((clientX - r.left) / r.width) * categories.length);
    setSel(Math.min(categories.length - 1, Math.max(0, i)));
  }
  const chosen = sel != null ? categories[sel] : null;
  const hasRough = categories.some((c) => c.rough);
  const hasGap = categories.some((c) => c.gap);
  const previousPath = ghost ? categories.map((c, i) => {
    if (c.previous == null) return "";
    const command = i > 0 && categories[i - 1].previous != null ? "L" : "M";
    return `${command}${M.left + (i + 0.5) * slot},${y(Math.max(0, c.previous))}`;
  }).join(" ") : "";
  const difference = chosen?.previous != null && chosen.values[0] != null ? chosen.values[0] - chosen.previous : null;

  return (
    <div ref={wrap}>
      {/* The selected value shows above the plot, as in Apple Health. */}
      <div className="mb-3 min-h-[3.25rem]" aria-live="polite">
        {chosen ? (
          <>
            <p className="t-title-1 figure">
              {chosen.values.map((v, s) => (v == null ? "–" : `${series.length > 1 ? `${series[s].name} ` : ""}${format(v)}`)).join("  ·  ")}
              <span className="unit ml-1">{unit}</span>
            </p>
            <p className="t-footnote text-text-2">
              {chosen.label}
              {chosen.rough && ` · ${roughNote}`}
              {chosen.detail?.length ? ` · ${chosen.detail.join(" · ")}` : ""}
            </p>
            {flagsOn && chosen.flag && <p className="t-footnote text-text-2" data-private>Bookmark: {chosen.flag}</p>}
            {ghost && <p className="t-footnote text-text-2" data-private>{difference == null ? "No comparable reading for this slot." :
              `${ghostLabel}: ${format(chosen.previous!)} ${unit} · difference ${difference > 0 ? "+" : ""}${format(difference)} ${unit}`}</p>}
          </>
        ) : average != null ? (
          <>
            <p className="t-title-1 figure">
              {format(average)}
              <span className="unit ml-1">{unit}</span>
            </p>
            <p className="t-footnote text-text-2">Average</p>
          </>
        ) : headerFallback ? (
          <>
            <p className="t-title-1 figure">{headerFallback.value}</p>
            <p className="t-footnote text-text-2">{headerFallback.caption}</p>
          </>
        ) : null}
      </div>
      {ghost && !chosen && <p className="t-footnote mb-2 text-text-2" data-private>{prior.length ? `Dashed line: ${ghostLabel}` : "No comparable period is recorded."}</p>}

      <div className="rounded-[12px] focus-within:ring-2 focus-within:ring-champagne">
        <input type="range" className="sr-only" aria-label={`Browse ${label} values`} min={0} max={categories.length - 1}
          value={sel ?? 0} aria-valuetext={chosen?.label ?? categories[0]?.label}
          onFocus={() => setSel((current) => current ?? 0)} onBlur={() => setSel(null)}
          onChange={(event) => setSel(event.currentTarget.valueAsNumber)} />
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y select-none" role="img" aria-labelledby={`${id}-t`}>
          <title id={`${id}-t`}>{label}</title>
          <defs>
            {series.map((s, i) => (
              <pattern key={s.name} id={`${id}-h${i}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill={s.color} fillOpacity="0.18" />
                <rect width="2.5" height="6" fill={s.color} fillOpacity="0.85" />
              </pattern>
            ))}
          </defs>
          {categories.map((c, i) =>
            c.gap ? <rect key={`gap-${c.label}-${i}`} x={M.left + i * slot} y={M.top} width={slot} height={plotH} fill="var(--text-3)" fillOpacity={0.16} /> : null,
          )}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="var(--separator)" strokeWidth={1} />
              <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fontWeight="500" fill="var(--text-3)">
                {format(t)}
              </text>
            </g>
          ))}
          {previousPath && <g data-private>
            <path d={previousPath} stroke="var(--text-2)" strokeDasharray="5 4" strokeWidth="2" opacity=".45" fill="none" />
            {categories.map((c, i) => c.previous != null && (i === 0 || categories[i - 1].previous == null) && categories[i + 1]?.previous == null ?
              <circle key={i} cx={M.left + (i + 0.5) * slot} cy={y(Math.max(0, c.previous))} r="2" fill="var(--text-2)" opacity=".45" /> : null)}
          </g>}
          {categories.map((c, i) => {
            const gx = M.left + i * slot + (slot - groupW) / 2;
            const dim = sel != null && sel !== i;
            return (
              <g key={c.label} opacity={dim ? 0.4 : 1}>
                {c.values.map((v, s) =>
                  v == null || v <= 0 ? null : (
                    <path
                      key={series[s].name}
                      className="bar-grow"
                      style={{ animationDelay: `${i * 40}ms` }}
                      d={column(gx + s * (barW + 2), y(v), barW, M.top + plotH - y(v))}
                      fill={c.rough ? `url(#${id}-h${s})` : series[s].color}
                      fillOpacity={c.rough ? 1 : 0.85}
                    />
                  ),
                )}
                {flagsOn && c.flag && (
                  <g data-private data-flag="">
                    <title>{`Bookmark: ${c.flag}`}</title>
                    <line x1={M.left + (i + 0.5) * slot} x2={M.left + (i + 0.5) * slot} y1={M.top} y2={M.top + plotH} stroke="var(--champagne)" strokeOpacity=".45" strokeDasharray="2 3" />
                    <path d={`M${M.left + (i + 0.5) * slot},${M.top - 2}v12l9,-4.5z`} fill="var(--champagne)" />
                  </g>
                )}
                {i % step === 0 && (
                  <text x={M.left + i * slot + slot / 2} y={H - 10} textAnchor="middle" fontSize="12" fontWeight="500" fill="var(--text-3)">
                    {c.label}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={M.left} x2={W - M.right} y1={y(0)} y2={y(0)} stroke="var(--separator-strong)" strokeWidth={1} />
          {/* H2 (17): watch-face ticks along the base, every fifth one longer. */}
          {Array.from({ length: 41 }, (_, i) => (
            <line key={`tick-${i}`} x1={M.left + ((W - M.left - M.right) * i) / 40} x2={M.left + ((W - M.left - M.right) * i) / 40} y1={y(0)} y2={y(0) + (i % 5 === 0 ? 7 : 3.5)} stroke="var(--text-3)" strokeOpacity={i % 5 === 0 ? 0.7 : 0.4} />
          ))}
          {reference && (
            <g>
              <line x1={M.left} x2={W - M.right} y1={y(reference.value)} y2={y(reference.value)} stroke="var(--text)" strokeWidth={1} opacity={0.55} />
              <text x={W - M.right + 6} y={y(reference.value) + 4} fontSize="12" fontWeight="500" fill="var(--text)">
                {reference.label}
              </text>
            </g>
          )}
          {average != null && !reference && (
            <g>
              <line x1={M.left} x2={W - M.right} y1={y(average)} y2={y(average)} stroke="var(--text-2)" strokeWidth={1} strokeDasharray="4 4" />
              <text x={W - M.right + 6} y={y(average) + 4} fontSize="12" fontWeight="500" fill="var(--text-2)">
                avg {format(average)}
              </text>
            </g>
          )}
          {/* One wide hit area: tap, or drag across to scrub. */}
          <rect
            ref={box}
            x={M.left}
            y={M.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerDown={(e) => {
              (e.currentTarget as SVGRectElement).setPointerCapture(e.pointerId);
              at(e.clientX);
            }}
            onPointerMove={(e) => (e.buttons > 0 || e.pointerType === "mouse") && at(e.clientX)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setSel(null)}
          />
        </svg>
      </div>

      {(series.length > 1 || hasRough || hasGap || flagsOn) && (
        <ul className="t-caption mt-2 flex flex-wrap gap-x-4 gap-y-1 text-text-2" aria-label="Legend">
          {series.length > 1 &&
            series.map((s) => (
              <li key={s.name} className="flex items-center gap-2">
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: s.color }} />
                {s.name}
              </li>
            ))}
          {flagsOn && (
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="inline-block h-3 w-2.5 bg-champagne [clip-path:polygon(0_0,100%_50%,0_100%)]" />
              Flag: a time bookmark; select the column to read it
            </li>
          )}
          {hasGap && (
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-2.5 rounded-[2px]" style={{ background: "var(--text-3)", opacity: 0.35 }} />
              Shaded: some data is missing
            </li>
          )}
          {hasRough && (
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="size-2.5 rounded-[2px]" style={{ background: "repeating-linear-gradient(45deg, var(--info) 0 2px, transparent 2px 4px)" }} />
              {roughNote}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
