"use client";

import { useFeed } from "@/components/live/feed-status";
import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";

import { formatPressure } from "./tire-sheet";

const wheels = [
  ["fl", "Front left"], ["fr", "Front right"], ["rl", "Rear left"], ["rr", "Rear right"],
] as const;
type Corner = (typeof wheels)[number][0];
export type SavedPressures = { values: Record<Corner, number | null>; at: string } | null;

export function useTirePressures(saved: SavedPressures, units: "psi" | "bar") {
  const { snap } = useLive();
  const feed = useFeed();
  const rows = wheels.map(([id, label]) => {
    const current = num(snap?.values[`tpms_pressure_${id}`]?.value);
    const sampledLive = feed.kind === "live" && current != null;
    return { id, label, value: formatPressure(sampledLive ? current : saved?.values[id] ?? null, units), sampledLive };
  });
  const liveCount = rows.filter((row) => row.sampledLive).length;
  const savedCount = rows.filter((row) => !row.sampledLive && row.value !== "—").length;
  const caption = liveCount
    ? savedCount ? `Live and saved pressures · ${saved?.at}` : "Live tire pressures"
    : savedCount ? `Saved · ${saved?.at}` : "No pressure readings yet";
  return { rows, caption };
}

export function PressureGrid({ rows }: { rows: ReturnType<typeof useTirePressures>["rows"] }) {
  return <span className="pressure-grid tabular-nums">
    {rows.map(({ id, label, value }, index) => <span key={id} style={{ gridColumn: index % 2 === 0 ? 1 : 3, gridRow: index < 2 ? 1 : 2 }} title={label}>
      <span className="sr-only">{label} </span>{value}
    </span>)}
    <span className="pressure-car" aria-hidden>
      <img src="/views/showroom/top-720.webp" alt="" width={120} height={68} />
    </span>
  </span>;
}

export function TirePressuresCard({ saved, units }: { saved: SavedPressures; units: "psi" | "bar" }) {
  const { rows, caption } = useTirePressures(saved, units);
  return <section aria-labelledby="tire-readings" className="grid max-w-lg gap-2 rounded-[18px] border bg-surface-1 p-4">
    <h2 id="tire-readings" className="t-headline">Tire pressures</h2>
    <PressureGrid rows={rows} />
    <p className="text-sm text-text-2">{caption}</p>
  </section>;
}
