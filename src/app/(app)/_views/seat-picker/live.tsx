"use client";

import { useEffect, useRef, useState } from "react";

import { useFeed } from "@/components/live/feed-status";
import { LazyMap } from "@/components/map/lazy-map";
import { useCar } from "@/components/views/use-car";
import { useDiscreet } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

const RAD = Math.PI / 180;
const bearing = (lon0: number, lat0: number, lon1: number, lat1: number) => ((Math.atan2((lon1 - lon0) * Math.cos(lat0 * RAD), lat1 - lat0) / RAD) + 360) % 360;
const metres = (lon0: number, lat0: number, lon1: number, lat1: number) => Math.hypot((lon1 - lon0) * 111320 * Math.cos(lat0 * RAD), (lat1 - lat0) * 110574);

/**
 * "Ride along live" (work order 7, L1): while the car is driving, the same low windshield view as the saved Driver's Seat, but following the live position. The live
 * position is a few seconds old at best, so the view says it is behind. The heading comes from the last two positions that were at least 6 metres apart (the live
 * feed has no heading), and the speed is the car's own live figure. Nothing is saved or sent anywhere. It appears only while the feed is live and the car is driving;
 * Privacy hides it (it would show the exact position).
 */
export function LiveSeat({ snapshot, tiles, theme }: { snapshot: CarSnapshot; tiles: "local" | "none"; theme: "dark" | "light" }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const discreet = useDiscreet();
  const [open, setOpen] = useState(false);
  const last = useRef<{ lon: number; lat: number } | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [seenAt, setSeenAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!reachable || !car.driving || car.lat == null || car.lon == null) return;
    const p = last.current;
    if (!p) last.current = { lon: car.lon, lat: car.lat };
    else if (metres(p.lon, p.lat, car.lon, car.lat) >= 6) {
      setHeading(bearing(p.lon, p.lat, car.lon, car.lat));
      last.current = { lon: car.lon, lat: car.lat };
    }
    setSeenAt(Date.now());
  }, [reachable, car.driving, car.lat, car.lon]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  if (!reachable || !car.driving || discreet) return null;
  const behind = seenAt && now ? Math.max(0, Math.round((now - seenAt) / 1000)) : null;
  const place = car.lat != null && car.lon != null ? { lon: car.lon, lat: car.lat, heading, driving: true } : null;
  return (
    <section aria-label="Ride along live" className="grid gap-2 rounded-2xl border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="t-subhead">The car is driving now.</p>
        <button type="button" className="min-h-11 rounded-xl border px-3" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{open ? "Stop riding along" : "Ride along live"}</button>
      </div>
      {open && place ? (
        <div className="grid gap-2">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border bg-black" data-private>
            {tiles === "none" ? <p className="p-4 text-sm text-text-2">The map files are not available here, so there is no road to draw.</p> : <LazyMap car={place} follow artLook="orbit" theme={theme} tiles={tiles} zoom={18.2} pitch={76} label="The road ahead, live" className="size-full" />}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-[12%] bottom-4 flex items-end justify-center gap-5 rounded-full bg-black/50 px-4 py-1 font-mono text-white backdrop-blur-sm">
              <span className="text-2xl font-semibold">{car.speed == null ? "–" : Math.round(car.speed)}<span className="ml-1 text-xs font-normal text-white/70">km/h</span></span>
              <span className="text-sm text-white/85">{car.battery == null ? "–%" : `${Math.round(car.battery)}%`}</span>
            </div>
          </div>
          <p className="t-footnote text-text-2" role="status">Live, about {behind == null ? "a few" : Math.max(2, behind)} seconds behind. The heading is worked out from the last two positions, so it settles after the first few metres. Buildings and roads are the local map; the figures are the car&apos;s own.</p>
        </div>
      ) : null}
    </section>
  );
}
