"use client";

import { useMemo } from "react";

import { useRouter } from "next/navigation";

import { SelectMenu } from "@/components/kit";
import type { LngLat, MapTiles } from "@/components/map/journal-map";
import { LazyMap } from "@/components/map/lazy-map";

export function ComparePickers({ options, a, b }: { options: { value: string; label: string }[]; a: string; b: string }) {
  const router = useRouter();
  const go = (na: string, nb: string) => router.push(`/drives/compare?${new URLSearchParams({ ...(na ? { a: na } : {}), ...(nb ? { b: nb } : {}) })}`);
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {[
        { key: "a", label: "Drive A", v: a, set: (v: string) => go(v, b) },
        { key: "b", label: "Drive B", v: b, set: (v: string) => go(a, v) },
      ].map((p) => (
        <div key={p.key} className="flex flex-col gap-1.5">
          <span className="t-subhead text-text-2">{p.label}</span>
          <SelectMenu label={p.label} value={p.v} onChange={p.set} options={[{ value: "", label: "Choose a drive" }, ...options]} className="w-full" />
        </div>
      ))}
    </div>
  );
}

/** One drive's route, in a single colour, fitted into a small map. */
export function MiniRoute({ series, tiles, theme }: { series: { lat: number[]; lon: number[] }; tiles: MapTiles; theme: "dark" | "light" }) {
  const route = useMemo(() => {
    const coords = series.lon.map((lo, i) => [lo, series.lat[i]] as LngLat);
    return { coords, colors: coords.map(() => (theme === "dark" ? "#d8c29d" : "#7a5c2e")) };
  }, [series, theme]);
  return <LazyMap car={null} route={route} follow={false} tiles={tiles} theme={theme} label="Route of this drive" className="h-[220px]" />;
}
