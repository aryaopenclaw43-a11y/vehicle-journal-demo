"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { Maximize2 } from "lucide-react";

import { InfoButton } from "@/components/kit";
import { StatusChip } from "@/components/live/status-chip";
import { useLive } from "@/components/live/live-provider";
import { LazyMap } from "@/components/map/lazy-map";
import type { LngLat, MapTiles } from "@/components/map/journal-map";
import { num } from "@/lib/car";
import type { OpenTrip, Place } from "@/server/home";

const dur = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h${m % 60 ? ` ${m % 60} min` : ""}` : `${Math.round(h / 24)} days`;
};

/** Live position, the path of the current drive, and the place header. Falls back to the last saved position. */
function useLiveCar(place: Place, openTrip: OpenTrip) {
  const { snap } = useLive();
  const v = (k: string) => snap?.values[k]?.value;
  const lat = num(v("latitude")) ?? place.lat;
  const lon = num(v("longitude")) ?? place.lon;
  const heading = num(v("heading")) ?? place.heading;
  const state = v("state");
  const driving = state === "driving";
  const since = v("since");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // The drive TeslaMate has open now: its saved points, topped up with live points as they arrive.
  const [trace, setTrace] = useState<LngLat[]>([]);
  const tripId = useRef<number | null>(openTrip?.id ?? null);
  useEffect(() => {
    if (!driving) {
      setTrace([]);
      return;
    }
    let dead = false;
    const load = async () => {
      try {
        if (tripId.current == null) {
          const r = await fetch("/api/live/trip", { cache: "no-store" });
          tripId.current = ((await r.json()) as { trip: OpenTrip }).trip?.id ?? null;
        }
        if (tripId.current == null) return;
        const r = await fetch(`/api/drives/${tripId.current}/route`, { cache: "no-store" });
        const j = (await r.json()) as { points: [number, number][] };
        if (!dead) setTrace(j.points.map(([la, lo]) => [lo, la] as LngLat));
      } catch { /* Keep the last visible trace when the feed is unavailable. */ }
    };
    void load();
    const t = window.setInterval(load, 30_000);
    return () => {
      dead = true;
      window.clearInterval(t);
    };
  }, [driving]);
  useEffect(() => {
    if (!driving || lat == null || lon == null) return;
    setTrace((tr) => {
      const last = tr[tr.length - 1];
      return last && last[0] === lon && last[1] === lat ? tr : [...tr, [lon, lat]];
    });
  }, [driving, lat, lon]);

  const car = lat != null && lon != null ? { lat, lon, heading, driving } : null;
  const parked = !driving && since ? dur(now - new Date(since).getTime()) : null;
  return { car, trace, driving, parked, state };
}

/** Home card: the map fills the whole card and follows the car. The place name sits on the map; the arrows open /map. */
export function LiveMapCard({ place, openTrip, tiles, theme, ring }: { place: Place; openTrip: OpenTrip; tiles: MapTiles; theme: "dark" | "light"; ring?: { rangeKm: number | null; factor: number; whKm: number | null } }) {
  const { car, trace, driving, parked } = useLiveCar(place, openTrip);
  const { snap } = useLive();
  // G3 (10): how far the charge reaches in a straight line at the recent efficiency, and half of that for "and back".
  const rated = num(snap?.values.rated_battery_range_km?.value) ?? ring?.rangeKm ?? null;
  const reach = rated != null && ring ? rated * ring.factor : null;
  const title = driving ? "On the road" : (place.name ?? "Where the car is");
  const line = driving ? "The map follows the car." : [parked ? `Parked for ${parked}` : null, place.name && place.address && !place.address.startsWith(place.name) ? place.address : null].filter(Boolean).join(", ");
  return (
    <section aria-label="Where the car is" className="relative h-full min-h-[340px] overflow-hidden rounded-[28px] border bg-surface-1 shadow-[var(--card-highlight)] lg:min-h-[400px]">
      <div className="absolute inset-0">
        <LazyMap car={car} path={trace} follow tiles={tiles} theme={theme} rangeRing={reach != null ? { km: reach } : null} liveMarker={!!snap?.connected} label={place.name ? `Map: ${place.name}` : "Map of the car's position"} className="h-full rounded-none" />
      </div>
      {reach != null && ring && (
        <div className="material absolute top-14 left-3 z-10 flex items-center gap-1 rounded-full py-0.5 pr-0.5 pl-3">
          <span className="t-footnote">Reach about {Math.round(reach)} km <span className="text-text-2">· straight line</span></span>
          <InfoButton
            title="Range ring"
            math={[
              { label: "Rated range now", value: `${Math.round(rated as number)} km` },
              { op: "×", label: "Rated against your recent use", value: ring.factor.toFixed(2), note: ring.whKm ? `the last 30 days used about ${Math.round(ring.whKm)} Wh/km` : "no recent drives, so 1.00" },
              { op: "=", label: "Outer ring, as the crow flies", value: `${Math.round(reach)} km` },
              { label: "Inner ring, out and back", value: `${Math.round(reach / 2)} km` },
            ]}
          >
            <p>A plain circle around the car, not a route: roads are longer than a straight line, and no routing service is asked.</p>
          </InfoButton>
        </div>
      )}
      <StatusChip className="absolute top-3 left-3 z-10 bg-[var(--material)] backdrop-blur" />
      <div className="material absolute right-14 bottom-3 left-3 z-10 flex items-center gap-2 rounded-[18px] py-2 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h2 className="t-headline truncate">{title}</h2>
          {line && <p className="t-footnote truncate text-text-2">{line}</p>}
        </div>
        <Link href="/map" aria-label="Open the full map" title="Open the full map" className="press grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-3">
          <Maximize2 className="size-5" strokeWidth={1.75} aria-hidden />
        </Link>
      </div>
    </section>
  );
}

/** The full-screen map at /map. */
export function FullMap({ place, openTrip, tiles, theme }: { place: Place; openTrip: OpenTrip; tiles: MapTiles; theme: "dark" | "light" }) {
  const { car, trace, driving, parked } = useLiveCar(place, openTrip);
  return (
    <div className="relative">
      <LazyMap car={car} path={trace} follow tiles={tiles} theme={theme} label="Map of the car's position" className="h-[calc(100dvh-9rem)] min-h-[420px] rounded-[20px] md:h-[calc(100dvh-8rem)]" />
      <StatusChip className="absolute top-3 left-3 z-10 bg-[var(--material)] backdrop-blur" />
      <div className="material absolute right-3 bottom-3 left-3 z-10 rounded-[20px] px-4 py-3 md:right-auto md:max-w-sm">
        <p className="t-headline">{driving ? "On the road" : (place.name ?? "Where the car is")}</p>
        <p className="t-footnote text-text-2">{driving ? "The map follows the car." : [place.address, parked ? `parked for ${parked}` : null].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
  );
}
