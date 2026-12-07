"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/kit/card";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import { formatFigure } from "@/lib/figure-format";
import type { FigureValue } from "@/server/figures/registry";

type Reading = { day: string; value: string | number; source: string };

function Chart({ points }: { points: Reading[] }) {
  const numeric = points.flatMap((p) => typeof p.value === "number" ? [{ ...p, value: p.value }] : []);
  if (numeric.length < 2) return null;
  const lo = Math.min(...numeric.map((p) => p.value));
  const hi = Math.max(...numeric.map((p) => p.value));
  const first = Date.parse(numeric[0].day);
  const last = Date.parse(numeric[numeric.length - 1].day);
  return <svg className="h-24 w-full text-champagne" viewBox="0 0 320 96" role="img" aria-label="Recorded figure trend. Dates and values are listed below.">
    <polyline fill="none" stroke="currentColor" strokeWidth="2" points={numeric.map((p) => {
      const x = 8 + 304 * (Date.parse(p.day) - first) / Math.max(1, last - first);
      const y = hi === lo ? 48 : 88 - 80 * (p.value - lo) / (hi - lo);
      return `${x},${y}`;
    }).join(" ")} />
  </svg>;
}

const preference = "figure-explanation-depth";
export function FigureCard({ label, unit, value, points, simple, formula, inputs, previousDay, causes }: {
  label: string; unit: string; value: FigureValue; points: Reading[];
  simple: string; formula: string; inputs: { label: string; value: FigureValue }[]; previousDay: string; causes: string[];
}) {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const [full, setFull] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const sync = () => { try { setFull(localStorage.getItem(preference) === "full"); } catch { /* Use the in-memory display preference if storage is unavailable. */ } };
    sync();
    window.addEventListener(preference, sync);
    return () => window.removeEventListener(preference, sync);
  }, []);
  const hidden = discreet || (hide && unit.startsWith("CAD"));
  const prior = points.find((p) => p.day === previousDay)?.value;
  const delta = typeof prior === "number" && typeof value === "number" ? value - prior : null;
  async function copy() {
    if (hidden || value == null) return;
    const used = inputs.map((row) => `${row.label}: ${row.value ?? "Not recorded"}`).join(", ");
    try {
      await navigator.clipboard.writeText(`${label}: ${formatFigure(value, unit)}. ${formula}${used ? ` Inputs: ${used}.` : ""}`);
      setMessage("Copied");
    } catch {
      setMessage("Couldn’t copy on this device.");
    }
  }
  return <Card title={label}>
    {hidden ? <p>Figure values are hidden.</p> : <div className="grid min-w-0 gap-3" data-private>
      <p className="t-title-1">{formatFigure(value, unit)}</p>
      {delta != null && <p className="text-sm text-text-2">{delta === 0 ? "Since yesterday: No change." : causes.length
        ? `Since yesterday: ${delta > 0 ? "+" : "−"}${formatFigure(Math.abs(delta), unit)}. Recorded since then: ${causes.join("; ")}. These are possible causes, not an exact split.`
        : `Changed by ${formatFigure(Math.abs(delta), unit)} since yesterday; cause not identified.`}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="min-h-11 rounded-xl border px-3" type="button" aria-pressed={full} onClick={() => {
          setFull(!full);
          try { localStorage.setItem(preference, full ? "simple" : "full"); } catch { /* Use the in-memory display preference if storage is unavailable. */ }
          window.dispatchEvent(new Event(preference));
        }}>{full ? "Show simple explanation" : "Show full calculation"}</button>
        <button className="min-h-11 rounded-xl border px-3 disabled:opacity-50" type="button" disabled={value == null} onClick={copy}>Copy with maths</button>
      </div>
      {message && <p role="status">{message}</p>}
      <p className="text-text-2">{full ? formula : simple}</p>
      {full && inputs.length > 0 && <dl className="grid gap-1 text-sm">{inputs.map((row) => <div key={row.label} className="flex flex-wrap justify-between gap-2"><dt>{row.label}</dt><dd>{row.value ?? "Not recorded"}</dd></div>)}</dl>}
      <Chart points={points} />
      {points.length ? <details><summary className="min-h-11 cursor-pointer py-2">Dated readings</summary><ul className="grid gap-1">{[...points].reverse().map((p) => <li className="flex flex-wrap justify-between gap-2 text-sm" key={p.day}><time>{p.day}</time><span>{formatFigure(p.value, unit)} · {p.source}</span></li>)}</ul></details> : <p className="text-text-2">No dated readings have been saved yet.</p>}
    </div>}
  </Card>;
}
