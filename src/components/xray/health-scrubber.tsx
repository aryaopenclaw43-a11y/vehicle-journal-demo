"use client";

import { useState } from "react";

import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from "lucide-react";

import { XrayCar } from "./xray-car";

export type HealthMonth = { month: string; health: number };

const label = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * D2: a time-lapse of battery health. Drag the slider (or use the buttons or arrow keys) and the pack in the picture loses or
 * regains cells. Each month's figure is the average of the last three readings up to that month, the same way the Battery
 * page works out its headline, so the latest month matches that page.
 */
export function XrayWithHealth({ months, ...car }: { months: HealthMonth[] } & React.ComponentProps<typeof XrayCar>) {
  const [i, setI] = useState(Math.max(0, months.length - 1));
  const m = months[i];
  const go = (n: number) => setI(Math.max(0, Math.min(months.length - 1, n)));
  const btn = "press grid size-11 place-items-center rounded-full hover:bg-surface-2 disabled:opacity-40";

  return (
    <div className="flex flex-col gap-3">
      <XrayCar {...car} health={m ? Math.min(100, m.health) : null} />
      {months.length > 1 && m && (
        <fieldset className="min-w-0 flex items-center gap-1 rounded-[20px] border bg-surface-1 px-2 py-1" aria-label="Battery health over time">
          <button type="button" className={btn} aria-label="First month" disabled={i === 0} onClick={() => go(0)}>
            <ChevronFirst className="size-5" aria-hidden />
          </button>
          <button type="button" className={btn} aria-label="Previous month" disabled={i === 0} onClick={() => go(i - 1)}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <input
            type="range"
            min={0}
            max={months.length - 1}
            step={1}
            value={i}
            onChange={(e) => go(Number(e.target.value))}
            aria-label="Month"
            aria-valuetext={`${label(m.month)}, battery health ${m.health.toFixed(1)} percent`}
            className="min-w-0 flex-1 accent-[var(--accent)]"
          />
          <button type="button" className={btn} aria-label="Next month" disabled={i === months.length - 1} onClick={() => go(i + 1)}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
          <button type="button" className={btn} aria-label="Latest month" disabled={i === months.length - 1} onClick={() => go(months.length - 1)}>
            <ChevronLast className="size-5" aria-hidden />
          </button>
          <p className="t-subhead figure w-[10rem] shrink-0 whitespace-nowrap pr-2 text-right font-semibold">
            {label(m.month)} · {m.health.toFixed(1)}%
          </p>
        </fieldset>
      )}
    </div>
  );
}
