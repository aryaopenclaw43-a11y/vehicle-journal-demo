"use client";

import { useState } from "react";
import type { GlassPane } from "@/server/stained-glass";

export function StainedGlass({ panes, hour }: { panes: GlassPane[]; hour: number }) {
  const [selected, setSelected] = useState(0);
  const pane = panes[selected];
  if (!pane) return null;
  const light = 0.78 + Math.max(0, Math.sin((hour - 6) / 12 * Math.PI)) * 0.22;
  return (
    <div className="grid gap-3">
      <div className="relative isolate overflow-hidden rounded-2xl border bg-[#121b24]">
        <svg viewBox="0 0 720 600" className="block w-full" role="img" aria-label="Demo region neighbourhoods shown as stained glass"
          onPointerUp={(event) => {
            if (!(event.target instanceof SVGPolygonElement)) return;
            const index = Number(event.target.dataset.pane);
            if (Number.isInteger(index) && panes[index]) setSelected(index);
          }}>
          {panes.map(({ name, kind, center, polygon, arrivals }, i) => {
            const luminance = arrivals ? 30 + Math.min(37, Math.log2(arrivals + 1) * 8) : 15;
            const hue = kind === "macrohood" ? 37 : 157 + (i % 7) * 12;
            return <polygon key={`${name}:${center.join(",")}`} data-pane={i}
              points={polygon.map((point) => point.map((pixel) => pixel.toFixed(1)).join(",")).join(" ")}
              fill={`hsl(${hue} ${arrivals ? 66 : 21}% ${luminance * light}%)`}
              stroke={i === selected ? "#f8eac9" : "#0d1318"} strokeWidth={i === selected ? 4 : 2} strokeLinejoin="round">
              <title>{`${name} · ${arrivals} recorded ${arrivals === 1 ? "arrival" : "arrivals"}`}</title>
            </polygon>;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 opacity-40 mix-blend-soft-light" style={{ backgroundImage: "url(/views/maps/textures/stained-glass-grain-720.webp)" }} />
      </div>
      <label className="grid gap-1 text-sm">
        Neighbourhood
        <select className="min-h-11 w-full rounded-lg border bg-surface-1 px-3" value={selected} onChange={(event) => setSelected(Number(event.currentTarget.value))}>
          {panes.map(({ name, center }, index) => <option key={`${name}:${center.join(",")}`} value={index}>{name}</option>)}
        </select>
      </label>
      <p className="rounded-xl border bg-surface-1 p-3 text-sm" aria-live="polite"><strong>{pane.name}</strong> · {pane.arrivals} recorded {pane.arrivals === 1 ? "arrival" : "arrivals"}</p>
      <p className="text-sm text-text-2">Each arrival goes to the nearest neighbourhood label in the local street tiles. The panes show areas around those labels within the artwork’s Demo region frame.</p>
    </div>
  );
}
