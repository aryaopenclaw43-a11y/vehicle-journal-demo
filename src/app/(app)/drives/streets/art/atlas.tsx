"use client";

import { LazyMap } from "@/components/map/lazy-map";
import type { MapArtLook } from "@/components/map/map-style";
import { useDiscreet, useMotionAllowed } from "@/lib/motion-pref";
import { useState } from "react";
import { MetroAtlas } from "./metro";

export type AtlasRoute = { name: string; id: number; points: [number, number][]; runs: number; speed: number | null };
export type AtlasMode = "metro" | "flow";

const TEXTURES: Partial<Record<string, { file: string; blend: string; opacity: number; size: string }>> = {
  milled: { file: "milled-aluminium", blend: "overlay", opacity: 0.4, size: "512px" },
  watercolour: { file: "watercolour-paper", blend: "multiply", opacity: 0.45, size: "512px" },
  orbit: { file: "stained-glass-grain", blend: "soft-light", opacity: 0.6, size: "640px" },
};

export function AtlasMap({ look, theme, tiles, glass = false }: { look: MapArtLook; theme: "dark" | "light"; tiles: "local" | "none"; glass?: boolean }) {
  if (useDiscreet()) return <p>Map details are hidden in Privacy and Demo.</p>;
  return <div className="grid gap-2" data-private>
    <div className="relative">
      <LazyMap car={null} artLook={look} theme={theme} tiles={tiles} label="Local map artwork" className="h-[450px] w-full" />
      {(() => {
        const t = TEXTURES[glass ? "orbit" : look];
        if (!t || (look === "orbit" && !glass)) return null;
        return <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit]" style={{ backgroundImage: `url(/views/maps/textures/${t.file}-720.webp)`, backgroundSize: t.size, mixBlendMode: t.blend as "overlay", opacity: t.opacity }} />;
      })()}
    </div>
    {look === "milled" && <p className="text-sm text-text-2">Brushed aluminium grain over the local map (a generated texture, an illustration). Roads and buildings come from the local map.</p>}
    {look === "watercolour" && <p className="text-sm text-text-2">Watercolour paper grain over the local map (a generated texture, an illustration).</p>}
  </div>;
}

export function RouteAtlas({ routes, mode }: { routes: AtlasRoute[]; mode: AtlasMode }) {
  return mode === "metro" ? <MetroAtlas routes={routes} /> : <FlowAtlas routes={routes} />;
}

function FlowAtlas({ routes }: { routes: AtlasRoute[] }) {
  const motion = useMotionAllowed();
  const discreet = useDiscreet();
  const [selected, setSelected] = useState<number | null>(null);
  if (discreet) return <p>Route details are hidden in Privacy and Demo.</p>;
  if (!routes.length) return <p>Not enough matching routes for this period.</p>;
  const all = routes.flatMap((route) => route.points);
  const minX = Math.min(...all.map(([x]) => x));
  const minY = Math.min(...all.map(([, y]) => y));
  const scale = Math.min(360 / Math.max(1, Math.max(...all.map(([x]) => x)) - minX), 240 / Math.max(1, Math.max(...all.map(([, y]) => y)) - minY));
  const plot = ([x, y]: [number, number]) => [20 + (x - minX) * scale, 260 - (y - minY) * scale] as const;
  return <div className="grid min-w-0 gap-3" data-private>
    <svg viewBox="0 0 400 280" className="w-full rounded-xl border bg-surface-2" role="img" aria-label="Repeated route flow">
      {routes.map((route, index) => {
        const line = route.points.map(plot);
        const routeColor = route.speed == null ? "#aca6a0" : route.speed > 60 ? "#e39e6b" : "#8dcfdf";
        const path = `M${line.map((point) => point.join(",")).join("L")}`;
        const tint = selected == null || selected === route.id ? 1 : 0.2;
        return <g key={route.id} opacity={tint}>
          <path d={path} stroke={routeColor} strokeWidth={Math.min(5, 1 + route.runs / 3)} strokeOpacity={0.5} fill="none" />
          {motion && <circle r="2" fill={routeColor}>
            <animateMotion path={path} dur={`${9 + index % 4}s`} repeatCount="indefinite" />
          </circle>}
        </g>;
      })}
    </svg>
    <ul className="grid gap-1">{routes.map((route, i) => <li key={route.id}><button className="min-h-11 w-full rounded-xl border px-3 text-left [overflow-wrap:anywhere]" type="button" aria-pressed={selected === route.id}
      onClick={() => setSelected(selected === route.id ? null : route.id)}>{i + 1}. {route.name} · {route.runs} runs</button></li>)}</ul>
  </div>;
}
