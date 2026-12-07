"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Sheet } from "@/components/kit";
import { LazyMap } from "@/components/map/lazy-map";
import { useDiscreet } from "@/lib/motion-pref";
import type { streetCells, StreetMode, streetRuns } from "@/server/streets";

type Cell = Awaited<ReturnType<typeof streetCells>>["cells"][number];
type Run = Awaited<ReturnType<typeof streetRuns>>[number];

function sample(cell: Cell, mode: StreetMode) {
  if (mode === "traffic") return cell.speed == null ? "Speed unavailable" : `${Math.round(cell.speed)} km/h average`;
  if (mode === "energy") return cell.intensity == null ? "Energy unavailable" : `${Math.round(cell.intensity)} Wh/km (estimate)`;
  if (mode === "stops") return `${(cell.stopped ?? 0).toFixed(1)} stationary minutes sampled`;
  return `First ${cell.first} · latest ${cell.newest}`;
}

function shade(cell: Cell, mode: StreetMode, selectedMonth: string) {
  if (mode === "explored") return cell.first.startsWith(selectedMonth) ? "#ffcf71" : "#726450";
  const level = mode === "traffic" ? (cell.speed ?? 0) / 70 : mode === "energy"
    ? Math.max(0, cell.intensity ?? 0) / 450 : (cell.stopped ?? 0) / 15;
  return level > 0.65 ? "#ec9268" : level > 0.3 ? "#d5b886" : "#80bcd1";
}

export function StreetsMap({ cells, mode, theme, tiles, month }: { cells: Cell[]; mode: StreetMode; theme: "dark" | "light"; tiles: "local" | "none"; month: string }) {
  const discreet = useDiscreet();
  const [selected, select] = useState<Cell | null>(null);
  const [runs, setRuns] = useState<Run[] | null | undefined>(undefined);
  useEffect(() => {
    if (discreet || !selected) return;
    const controller = new AbortController();
    setRuns(undefined);
    void fetch(`/api/street-cell?id=${selected.id}`, { signal: controller.signal }).then((res) => res.ok ? res.json() as Promise<Run[]> : null)
      .then(setRuns).catch(() => { if (!controller.signal.aborted) setRuns(null); });
    return () => controller.abort();
  }, [discreet, selected]);
  const spots = useMemo(() => cells.map((cell) => ({
    lon: cell.location[0], lat: cell.location[1], title: cell.id, size: 0.12, color: shade(cell, mode, month),
    lines: [sample(cell, mode), `${cell.passes} recorded drives`],
  })), [cells, mode, month]);
  if (discreet) return <p>Street readings are hidden in Privacy and Demo.</p>;
  if (!cells.length) return <p>Not enough recorded passes for these filters.</p>;
  return <div className="grid min-w-0 gap-3" data-private>
    <LazyMap car={null} tiles={tiles} theme={theme} className="h-[430px] w-full" spots={spots} trailsDefault label="Recorded 40 metre street cells"
      onSpot={(id) => select(cells.find((cell) => cell.id === id) ?? null)} />
    <details><summary className="min-h-11 cursor-pointer py-2">Read cells as a list</summary><ul className="grid gap-1">{cells.slice(0, 40).map((cell, i) => <li key={cell.id}>
      <button className="min-h-11 text-left text-champagne" type="button" onClick={() => select(cell)}>Cell {i + 1} · {sample(cell, mode)} · {cell.passes} drives</button>
    </li>)}</ul></details>
    <Sheet title="Drives through this cell" open={!!selected} onOpenChange={(open) => { if (!open) select(null); }}>
      {runs === undefined ? <p role="status">Reading the local index…</p> : runs === null ? <p>The drive list is unavailable.</p> : runs.length ? <>
        <p>First driven on {runs[0].day}. One row per completed drive.</p>
        <ul className="grid gap-1">{runs.map((run) => <li key={run.id}><Link href={`/drives/${run.id}`} className="flex min-h-11 flex-wrap items-center gap-2 text-champagne">
          <time>{run.day}</time><span>{run.mean_speed == null ? "Speed unavailable" : `${Math.round(run.mean_speed)} km/h`}</span>
          <span>{run.estimated_net_kwh == null ? "Energy unavailable" : `${run.estimated_net_kwh.toFixed(3)} kWh (estimate)`}</span>
        </Link></li>)}</ul>
      </> : <p>No indexed drives for this cell.</p>}
    </Sheet>
  </div>;
}
