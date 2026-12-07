"use client";

import { useState } from "react";

import { linearFit } from "@/lib/linear-fit";
import { useHideAmounts } from "@/lib/motion-pref";
import { offsetDay } from "@/lib/timeline";

const DRIVE = [
  ["temp", "Outside temperature", "°C"], ["wh", "Drive efficiency", "Wh/km"], ["km", "Distance", "km"],
  ["minutes", "Duration", "min"], ["speed", "Top speed", "km/h"], ["power", "Peak power", "kW"],
] as const;
const DAY = [
  ["weekday", "Weekday", ""], ["earnings", "Entered earnings and tips", "$"], ["temp", "Average drive temperature", "°C"],
  ["wh", "Drive efficiency", "Wh/km"], ["km", "Distance", "km"], ["minutes", "Driving time", "min"], ["count", "Drives", ""],
] as const;
type Field = (typeof DRIVE | typeof DAY)[number][0];
export type LabRow = { id: string; day: string; fields: Partial<Record<Field, number>> };
const WEEKDAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const limit = 30;
const pad = (a: number, b: number) => Math.max((b - a) * 0.05, a === b ? 1 : 0);

export function LabChart({ drives, days, today }: { drives: LabRow[]; days: LabRow[]; today: string }) {
  const [grain, setGrain] = useState<"drive" | "day">("drive");
  const [horizontal, setHorizontal] = useState<Field>("temp");
  const [vertical, setVertical] = useState<Field>("wh");
  const [period, setPeriod] = useState(90);
  const [page, setPage] = useState(0);
  const hide = useHideAmounts();
  const metrics = grain === "drive" ? DRIVE : DAY;
  const available = metrics.filter(([field]) => !(hide && field === "earnings"));
  const xMetric = available.find(([field]) => field === horizontal) ?? available[0];
  const yMetric = available.find(([field]) => field === vertical) ?? available[1];
  const pairs = (grain === "drive" ? drives : days).flatMap(({ id, day, fields }) => {
    const x = fields[xMetric[0]];
    const y = fields[yMetric[0]];
    return day >= offsetDay(today, 1 - period) && x != null && y != null && Number.isFinite(x) && Number.isFinite(y) ? [{ id, day, x, y }] : [];
  });
  const curve = xMetric[0] === "weekday" || yMetric[0] === "weekday" ? null : linearFit(pairs);
  const domain = (axis: "x" | "y") => {
    if (!pairs.length) return [0, 1];
    const min = pairs.reduce((current, point) => Math.min(current, point[axis]), Infinity);
    const max = pairs.reduce((current, point) => Math.max(current, point[axis]), -Infinity);
    return [min - pad(min, max), max + pad(min, max)];
  };
  const [xMin, xMax] = domain("x");
  const [yMin, yMax] = domain("y");
  const xAt = (value: number) => 48 + (value - xMin) / (xMax - xMin) * 530;
  const yAt = (value: number) => 260 - (value - yMin) / (yMax - yMin) * 234;
  const shown = Math.min(page, Math.max(0, Math.ceil(pairs.length / limit) - 1));
  const format = (value: number, metric: (typeof available)[number]) => {
    if (metric[0] === "weekday") return WEEKDAY[value - 1];
    if (metric[0] === "earnings") return value.toLocaleString("en-CA", { style: "currency", currency: "CAD" });
    return `${Number(value.toFixed(1)).toLocaleString("en-CA")} ${metric[2]}`.trim();
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border bg-surface-1 p-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">One dot per
          <select className="min-h-11 rounded-lg border bg-surface-2 px-2" value={grain} onChange={(event) => {
            const next = event.currentTarget.value === "day" ? "day" : "drive";
            setGrain(next); setHorizontal(next === "day" ? "weekday" : "temp"); setVertical(next === "day" && !hide ? "earnings" : "wh"); setPage(0);
          }}><option value="drive">Drive</option><option value="day">Day</option></select>
        </label>
        <label className="grid gap-1 text-sm">Recorded period
          <select className="min-h-11 rounded-lg border bg-surface-2 px-2" value={period} onChange={(event) => { setPeriod(Number(event.currentTarget.value)); setPage(0); }}>
            {[30, 90, 365].map((n) => <option key={n} value={n}>Last {n} days</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Horizontal axis
          <select className="min-h-11 rounded-lg border bg-surface-2 px-2" value={xMetric[0]} onChange={(event) => { setHorizontal(event.currentTarget.value as Field); setPage(0); }}>
            {available.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">Vertical axis
          <select className="min-h-11 rounded-lg border bg-surface-2 px-2" value={yMetric[0]} onChange={(event) => { setVertical(event.currentTarget.value as Field); setPage(0); }}>
            {available.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      {pairs.length ? (
        <figure className="rounded-xl border bg-surface-1 p-3">
          <figcaption className="font-semibold">{yMetric[1]} by {xMetric[1].toLowerCase()}</figcaption>
          <svg viewBox="0 0 600 294" role="img" aria-label="Scatter chart. Use the table for exact readings." className="mt-2 w-full">
            <path d="M48 26V260H578" fill="none" stroke="var(--separator-strong)" />
            {pairs.map(({ id, x, y }) => <circle key={id} cx={xAt(x)} cy={yAt(y)} r={pairs.length > 200 ? 2 : 3.5} fill="var(--accent)" opacity="0.65" />)}
            {curve && <svg aria-hidden="true" x="48" y="26" width="530" height="234" viewBox="48 26 530 234" overflow="hidden">
              <line x1={xAt(xMin)} y1={yAt(curve.slope * xMin + curve.intercept)} x2={xAt(xMax)} y2={yAt(curve.slope * xMax + curve.intercept)} stroke="var(--info)" strokeWidth="2" strokeDasharray="6 4" />
            </svg>}
            <text x="48" y="280" fill="var(--text-2)" fontSize="12">{xMetric[0] === "weekday" ? "Mon" : format(xMin, xMetric)}</text>
            <text x="578" y="280" textAnchor="end" fill="var(--text-2)" fontSize="12">{xMetric[0] === "weekday" ? "Sun" : format(xMax, xMetric)}</text>
          </svg>
          <p className="text-sm text-text-2">{pairs.length} recorded {pairs.length === 1 ? "pair" : "pairs"}. {curve ? `Pearson correlation: ${curve.correlation.toFixed(2)}. Moving together is not proof of cause.` : "A trend line needs two varying numeric measures and at least three pairs."}</p>
        </figure>
      ) : <p className="text-text-2">No records have both measures for this period.</p>}
      {pairs.length > 0 && (
        <details className="rounded-xl border bg-surface-1 p-3">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Read the numbers</summary>
          <table className="w-full text-left text-sm">
            <thead><tr><th scope="col">Day</th><th scope="col">{xMetric[1]}</th><th scope="col">{yMetric[1]}</th></tr></thead>
            <tbody>{pairs.slice(shown * limit, (shown + 1) * limit).map(({ id, day, x, y }) => <tr key={id} className="border-t border-separator">
              <td className="py-2">{day}</td><td>{format(x, xMetric)}</td><td>{format(y, yMetric)}</td>
            </tr>)}</tbody>
          </table>
          {pairs.length > limit && <div className="mt-2 flex items-center gap-3">
            <button type="button" disabled={shown === 0} onClick={() => setPage(shown - 1)} className="min-h-11 rounded-lg border px-3 disabled:opacity-50">Previous</button>
            <span>{shown + 1} of {Math.ceil(pairs.length / limit)}</span>
            <button type="button" disabled={(shown + 1) * limit >= pairs.length} onClick={() => setPage(shown + 1)} className="min-h-11 rounded-lg border px-3 disabled:opacity-50">Next</button>
          </div>}
        </details>
      )}
    </div>
  );
}
