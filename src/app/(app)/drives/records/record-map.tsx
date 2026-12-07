"use client";

import Link from "next/link";

import { LazyMap } from "@/components/map/lazy-map";
import { useDiscreet } from "@/lib/motion-pref";

type RecordSpot = { id: number; lon: number; lat: number; label: string; value: string };

export function RecordMap({ records, theme }: { records: RecordSpot[]; theme: "light" | "dark" }) {
  const discreet = useDiscreet();
  if (discreet) return <p className="text-text-2">The record map is hidden while Privacy or Demo is on.</p>;
  const grouped = Map.groupBy(records, (r) => `${r.lon},${r.lat}`);
  const spots = [...grouped.values()].map((group) => ({
    lon: group[0].lon, lat: group[0].lat, size: 9, color: "#d8ae69",
    title: group.map((r) => r.label).join(" · "), lines: group.map((r) => `${r.label}: ${r.value}`),
  }));
  return (
    <div data-private className="grid gap-3">
      <LazyMap car={null} follow={false} spots={spots} tiles="local" theme={theme} label="Recorded arrival points for drive records" className="h-80" />
      <ul className="grid gap-2 sm:grid-cols-2" aria-label="Records on the map">
        {records.map((row) => <li key={row.label}><Link className="flex min-h-11 items-center gap-2 rounded-lg border px-3" href={`/drives/${row.id}`}>
          <span>{row.label}</span><span className="ml-auto whitespace-nowrap text-text-2">{row.value}</span>
        </Link></li>)}
      </ul>
    </div>
  );
}
