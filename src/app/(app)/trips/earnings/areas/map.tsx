"use client";

import { useState } from "react";
import { LazyMap } from "@/components/map/lazy-map";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import { money } from "@/lib/format";
import type { earningAreas } from "@/server/earning-areas";

type Areas = Omit<Awaited<ReturnType<typeof earningAreas>>, "allocations">;
export function EarningsAreaMap({ view, data, theme, tiles }: { view: "pickups" | "waiting" | "zones"; data: Areas; theme: "light" | "dark"; tiles: "local" | "none" }) {
  const [hour, setHour] = useState(24);
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  if (discreet || (view === "zones" && hide)) return <p>Earnings map details are hidden.</p>;
  const pickups = data.pickups.filter((p) => hour === 24 || p.hour === hour);
  const spots = view === "waiting" ? data.waiting.map((p) => ({ lat: p.lat, lon: p.lon,
    size: Math.min(1, Math.sqrt(p.minutes ?? 0) / 18), title: "Waiting area",
    lines: [`${p.shifts} shifts · ${p.count} intervals`, p.minutes == null ? "Not enough yet" : `${Math.round(p.minutes)} total min · ${Math.round(p.median ?? 0)} median min`],
  })) : view === "zones" ? data.zones.map((p) => ({ lat: p.lat, lon: p.lon,
    size: Math.min(1, Math.sqrt(Math.max(0, p.perHour ?? 0)) / 10), title: "Pickup zone",
    lines: [`${p.shifts} shifts · ${p.count} recorded starts`, p.perHour == null ? "Not enough yet" : `${money(p.perHour, true)} an hour (estimate)`],
  })) : [];
  return <div className="grid min-w-0 gap-3" data-private>
    {view === "pickups" && <label className="grid gap-1">Demo region start hour · {hour === 24 ? "All hours" : `${String(hour).padStart(2, "0")}:00`}
      <input type="range" min={0} max={24} step={1} className="h-11 w-full accent-champagne" value={hour} onChange={(e) => setHour(Number(e.target.value))} />
    </label>}
    {view === "pickups" && pickups.length ? <LazyMap car={null} label="Starts of Uber-tagged drives" theme={theme} tiles={tiles} heat={pickups} className="h-[440px] w-full" trailsDefault />
      : spots.length ? <LazyMap car={null} label={view === "zones" ? "Estimated dollars per hour by pickup zone" : "Waiting between consecutive Uber drives"} theme={theme} tiles={tiles} spots={spots} className="h-[440px] w-full" trailsDefault />
      : <p>{view === "pickups" ? "No tagged drive starts in this hour." : `Not enough yet. ${data.shifts} completed shifts match a tagged drive.`}</p>}
    {!!spots.length && <details><summary className="min-h-11 cursor-pointer py-2">Read the areas as a list</summary><ul className="grid gap-2">{spots.map((p, i) => <li key={i}>{p.title} {i + 1} · {p.lines.join(" · ")}</li>)}</ul></details>}
  </div>;
}
