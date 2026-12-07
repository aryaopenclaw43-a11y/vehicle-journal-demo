"use client";

import { useMemo } from "react";

import type { MapTiles } from "@/components/map/journal-map";
import { LazyMap } from "@/components/map/lazy-map";

type Spot = { lon: number; lat: number; kwh: number; title: string; lines: string[] };

export function SpotsMap({ spots, tiles, theme }: { spots: Spot[]; tiles: MapTiles; theme: "dark" | "light" }) {
  const sized = useMemo(() => {
    const max = Math.max(...spots.map((s) => s.kwh), 1);
    return spots.map((s) => ({ lon: s.lon, lat: s.lat, size: Math.sqrt(s.kwh / max), title: s.title, lines: s.lines }));
  }, [spots]);
  return <LazyMap car={null} spots={sized} follow={false} tiles={tiles} theme={theme} label="Map of every place the car has charged" className="h-[calc(100dvh-14rem)] min-h-[380px] rounded-[20px]" />;
}
