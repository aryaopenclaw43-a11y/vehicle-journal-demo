"use client";

import type { CSSProperties } from "react";

import { useBonesOn } from "@/lib/bones-state";
import { casebackGears, gearPath } from "@/lib/gears";
import { motionAllowed, useHideAmounts, usePrivacy } from "@/lib/motion-pref";

export type Caseback = { inputs: { label: string; text: string; short: string }[]; result: string };

/**
 * The back of a dial in "Show the bones": the figure's inputs as small gears meshing into the output gear, which carries the value.
 * The gears turn to the dial's value when the blueprint comes on (still with motion off). Hide amounts and Privacy cover the numbers.
 */
export function CasebackFace({ caseback, value, size, label }: { caseback: Caseback; value: number; size: number; label: string }) {
  const on = useBonesOn();
  const hideAmounts = useHideAmounts();
  const privacy = usePrivacy();
  const covered = hideAmounts || privacy;
  const gears = casebackGears(caseback.inputs.length);
  const turn = on && !covered ? Math.max(0, Math.min(1, value)) * 360 : 0;
  const animate = typeof window !== "undefined" && motionAllowed();
  const text = (i: number) => (covered ? "•••" : i < 0 ? caseback.result : caseback.inputs[i].short);
  return (
    <figure className="m-0 grid justify-items-center gap-2" style={{ "--s": `${size}px` } as CSSProperties}>
      <svg viewBox="0 0 200 200" role="img" aria-label={covered ? `Caseback. ${caseback.inputs.map((row) => `${row.label} hidden`).join(", ")}. Result hidden.` : `${label}, caseback. ${caseback.inputs.map((row) => `${row.label} ${row.text}`).join(", ")}. Result ${caseback.result}.`} className="size-(--s) overflow-visible">
        {gears.map((g, k) => (
          <g key={k} transform={`translate(${g.cx} ${g.cy})`}>
            <g style={{ transform: `rotate(${g.rotation + g.ratio * turn}deg)`, transition: animate ? "transform 1100ms var(--ease-out)" : "none" }}>
              <path d={gearPath(g.teeth)} fill="var(--surface-2)" stroke={g.role === "output" ? "var(--accent)" : "var(--text-3)"} strokeWidth="1.4" strokeLinejoin="round" />
              <circle r={g.role === "output" ? 22 : 13} fill="none" stroke="var(--separator-strong)" strokeWidth="1" />
            </g>
            <text textAnchor="middle" dominantBaseline="central" fontSize={g.role === "output" ? 13 : 9} className="figure" fill="var(--text)">
              {text(g.role === "output" ? -1 : k - 1)}
            </text>
          </g>
        ))}
      </svg>
      <dl className="grid w-full max-w-[16rem] gap-0.5 text-xs text-text-2">
        {caseback.inputs.map((row) => (
          <div key={row.label} className="flex justify-between gap-2"><dt>{row.label}</dt><dd className="figure text-text">{covered ? "hidden" : row.text}</dd></div>
        ))}
        <div className="flex justify-between gap-2 border-t border-separator pt-0.5"><dt>Result</dt><dd className="figure text-text">{covered ? "hidden" : caseback.result}</dd></div>
      </dl>
    </figure>
  );
}
