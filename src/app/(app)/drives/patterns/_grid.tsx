"use client";

import { useState } from "react";

import { Disclosure, Segmented } from "@/components/kit";
import { Card } from "@/components/kit/card";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "a" : "p"}`;

/** A 7 by 24 grid. Colour strength shows how much, and tapping a square shows the exact number above the grid. */
export function PatternGrid({ count, km, drives }: { count: number[][]; km: number[][]; drives: number }) {
  const [metric, setMetric] = useState<"count" | "km">("count");
  const [pick, setPick] = useState<[number, number] | null>(null);
  const data = metric === "count" ? count : km;
  const max = Math.max(...data.flat(), 1);
  const fmt = (v: number) => (metric === "count" ? `${v} ${v === 1 ? "drive" : "drives"}` : `${v.toFixed(1)} km`);
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Show" value={metric} onChange={setMetric} options={[{ value: "count", label: "Drives" }, { value: "km", label: "Km" }]} className="w-48" />
        <p className="t-subhead text-text-2" aria-live="polite">
          {pick ? `${DAYS[pick[0]]} ${hourLabel(pick[1])}: ${fmt(data[pick[0]][pick[1]])}` : `${drives} drives in all. Tap a square.`}
        </p>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[560px] max-md:[@media(pointer:coarse)]:min-w-[1176px]">
          <fieldset className="grid min-w-0 gap-[3px]" style={{ gridTemplateColumns: "2.5rem repeat(24, minmax(0, 1fr))" }} aria-label="Drives by weekday and hour">
            <span />
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="t-caption text-center text-text-3">
                {h % 3 === 0 ? hourLabel(h) : ""}
              </span>
            ))}
            {data.map((row, d) => (
              <div key={DAYS[d]} className="contents">
                <span className="t-caption self-center text-text-2">{DAYS[d]}</span>
                {row.map((v, h) => (
                  <button
                    key={`${d}-${h}`}
                    type="button"
                    aria-label={`${DAYS[d]} ${hourLabel(h)}: ${fmt(v)}`}
                    onClick={() => setPick([d, h])}
                    className="aspect-square min-h-6 rounded-[4px] bg-champagne"
                    style={{ opacity: v === 0 ? 0.06 : 0.2 + 0.8 * (v / max), outline: pick && pick[0] === d && pick[1] === h ? "2px solid var(--text)" : undefined }}
                  />
                ))}
              </div>
            ))}
          </fieldset>
        </div>
      </div>
      <Disclosure label="Show numbers" className="mt-2">
        <div className="overflow-x-auto">
          <table className="t-footnote w-full min-w-[560px] tabular-nums">
            <thead className="text-text-2">
              <tr>
                <th className="py-1 text-left font-normal" />
                {Array.from({ length: 24 }, (_, h) => (
                  <th key={h} className="px-0.5 text-right font-normal">
                    {hourLabel(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, d) => (
                <tr key={DAYS[d]} className="border-t border-separator">
                  <th className="py-1 text-left font-normal">{DAYS[d]}</th>
                  {row.map((v, h) => (
                    <td key={`${d}-${h}`} className="px-0.5 text-right">
                      {v === 0 ? "" : metric === "count" ? v : v.toFixed(0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Disclosure>
    </Card>
  );
}
