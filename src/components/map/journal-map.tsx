"use client";

import { gapAt, type RecordedTrack, recordingGaps, sampleIndex, trackPosition } from "@/lib/replay";

import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { Map as MlMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { Layers } from "lucide-react";

import { Btn } from "@/components/kit/button";
import { cn } from "@/lib/cn";

import { COLORS, type GlobeLight, type MapArtLook, type MapInfo, type MapTiles, styleFor } from "./map-style";

export type { MapTiles } from "./map-style";
export type LngLat = [number, number];
/** A whole drive for the replay: seconds from the start, and the position at each of those moments. */
export type Track = RecordedTrack;
/** The replay clock kept by the page: where the replay is, whether it runs, and how fast. */
export type Clock = { rt: number; playing: boolean; mult: number; readTime?: (stamp: number) => number; readRevision?: () => number };

type Props = {
  artLook?: MapArtLook;
  /** The Snow Globe: raised buildings, shadows and window lights for this hour of day (the map style is rebuilt when it changes). */
  globe?: GlobeLight;
  /** Fly mode camera: pitch in degrees and zoom (default 64 and 17.6, the chase view). The Driver's Seat uses a low, near-horizon eye view. */
  /** First zoom level when the map opens on a car (default 15.5). */
  zoom?: number;
  flyView?: { pitch: number; zoom: number; ahead?: number; hideCar?: boolean };
  /** Where the car is: longitude, latitude, and the direction of travel in degrees (null when unknown). */
  car: { lon: number; lat: number; heading: number | null; driving: boolean } | null;
  /** The path of the current drive, as [longitude, latitude] pairs. */
  path?: LngLat[];
  /** A finished route drawn in colours, one colour per point (item 26). The map fits itself around it. */
  route?: { coords: LngLat[]; colors: string[]; breakBefore?: boolean[] };
  /** Visited cells for the heat map (item 30): longitude, latitude and a visit count. */
  heat?: { lon: number; lat: number; n: number }[];
  /** Places drawn as circles sized by energy, with a popup of lines when tapped (item 67). */
  spots?: { lon: number; lat: number; size: number; title: string; lines: string[]; color?: string }[];
  onSpot?: (title: string) => void;
  fitOverlays?: boolean;
  pitch?: number;
  hideReplayCar?: boolean;
  avoidTrackGaps?: boolean;
  replayFollow?: boolean;
  snapReplay?: boolean;
  /** Keep the car in view while it moves. A drag by the owner pauses this until "Recentre". */
  follow?: boolean;
  /** 3D view: tilt the map and let the camera follow behind the car, turning with it. */
  fly?: boolean;
  /** Replay of a finished drive. The map moves the car along it smoothly, following the clock. */
  track?: Track | null;
  clock?: Clock;
  tiles: MapTiles;
  theme: "dark" | "light";
  className?: string;
  label: string;
  /** Light Trails colours by time: which seconds of the replay belong to an Uber or family drive. */
  trailTones?: { start: number; end: number; color: string }[];
  /** Light Trails is a dark look; in the light theme it is offered only where this is true (cinema mode). */
  allowTrailsInLight?: boolean;
  /** G4 (13): a second, translucent car that drives this earlier run on the same clock. `onGhostGap` hears seconds ahead (positive) or behind. */
  ghost?: Track | null;
  /** H3 (30): the car marker pulses a slow ring only while the data is live. */
  liveMarker?: boolean;
  onGhostGap?: (seconds: number) => void;
  /** G3 (10): a soft ring around the car for how far the charge reaches, and an inner one for "and back". Straight-line radii in km. */
  rangeRing?: { km: number } | null;
  /** Open in Light Trails (cinema mode asks for it). */
  trailsDefault?: boolean;
  /** Changes when a replay ends: the camera eases out to fit the whole track. */
  recapKey?: number;
  fitRequest?: number;
  onSceneStatus?: (status: "ready" | "unavailable") => void;
};

const TRAIL = "#d8c29d";

let infoP: Promise<MapInfo | null> | null = null;
/** What map files are stored on this PC. Asked once per page. */
const getInfo = () => (infoP ??= fetch("/api/tiles/info").then((r) => (r.ok ? (r.json() as Promise<MapInfo>) : null)).catch(() => null));

const RAD = Math.PI / 180;
const short = (d: number) => ((d + 540) % 360) - 180;
function bearingOf(a: LngLat, b: LngLat) {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
  const x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}
const metres = (a: LngLat, b: LngLat) => Math.hypot((b[0] - a[0]) * 111320 * Math.cos(a[1] * RAD), (b[1] - a[1]) * 111320);
/** A point some metres forward and to the right of another, for a given heading. */
function offset(p: LngLat, heading: number, forward: number, right = 0): LngLat {
  const s = Math.sin(heading * RAD);
  const c = Math.cos(heading * RAD);
  return [p[0] + (forward * s + right * c) / (111320 * Math.cos(p[1] * RAD)), p[1] + (forward * c - right * s) / 111320];
}

// The little 3D car: body, cabin and four wheels as blocks. Sizes are fractions of the car's length.
const BODY: [number, number][] = [[0.5, 0.12], [0.46, 0.19], [-0.47, 0.2], [-0.5, 0.15], [-0.5, -0.15], [-0.47, -0.2], [0.46, -0.19], [0.5, -0.12]];
const CABIN: [number, number][] = [[0.1, 0.15], [0.03, 0.17], [-0.3, 0.17], [-0.37, 0.14], [-0.37, -0.14], [-0.3, -0.17], [0.03, -0.17], [0.1, -0.15]];
const WHEEL = (f: number, r: number): [number, number][] => [[f + 0.075, r + 0.03], [f - 0.075, r + 0.03], [f - 0.075, r - 0.03], [f + 0.075, r - 0.03]];
function carShape(p: LngLat, heading: number, len: number) {
  const part = (pts: [number, number][], b: number, h: number, c: string) => {
    const ring = pts.map(([f, r]) => offset(p, heading, f * len, r * len));
    ring.push(ring[0]);
    return { type: "Feature", properties: { b: b * len, h: h * len, c }, geometry: { type: "Polygon", coordinates: [ring] } };
  };
  return {
    type: "FeatureCollection",
    features: [
      ...[[0.31, 0.19], [0.31, -0.19], [-0.31, 0.19], [-0.31, -0.19]].map(([f, r]) => part(WHEEL(f, r), 0, 0.13, "#0b0b0d")),
      part(BODY, 0.05, 0.19, "#efe9dc"),
      part(CABIN, 0.19, 0.29, "#17181c"),
    ],
  };
}
const EMPTY = { type: "FeatureCollection", features: [] };

function arrow(heading: boolean, theme: "dark" | "light", live = false) {
  const c = COLORS[theme];
  const el = document.createElement("div");
  el.style.cssText = "width:28px;height:28px";
  el.className = "car-marker";
  el.dataset.live = live ? "true" : "false";
  // H3 (30): a small top-down car outline pointing the way it is heading; a plain dot when no heading is known.
  el.innerHTML = heading
    ? `<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><path d="M14 2.5c4 0 5.4 3.4 5.6 6.6l.5 12.2c.1 2.6-1.8 4.2-6.1 4.2s-6.2-1.6-6.1-4.2l.5-12.2C8.6 5.9 10 2.5 14 2.5z" fill="${c.dot}" stroke="${c.ring}" stroke-width="1.6" stroke-linejoin="round"/><path d="M10.2 10.4c1-1 2.3-1.4 3.8-1.4s2.8.4 3.8 1.4l-.4 3.6h-6.8z M10.6 19.4h6.8l.3 2.4h-7.4z" fill="${c.ring}" fill-opacity=".75"/></svg>`
    : `<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="9" fill="${c.dot}" stroke="${c.ring}" stroke-width="3"/></svg>`;
  return el;
}

/**
 * The one map used by the live map card, /map and later the drive pages. Shows the car as a marker that points in the
 * direction of travel and glides between updates, the path of the current drive, and a Recentre button after the owner
 * pans away. With tiles "none" the background is plain, so no outside server is contacted.
 */
export default function JournalMap({ car, path, route, heat, spots, onSpot, fitOverlays = true, pitch, hideReplayCar = false, avoidTrackGaps = false, replayFollow = false, snapReplay = false, follow = true, fly = false, track, clock, tiles, theme, className, label, trailTones, allowTrailsInLight = false, trailsDefault = false, recapKey = 0, fitRequest = 0, onSceneStatus, rangeRing = null, ghost = null, onGhostGap, liveMarker = false, artLook, globe, flyView, zoom }: Props) {
  // The view can be switched between photos, streets and Light Trails on the map itself; Settings decides which of the first two it opens with.
  const [mode, setMode] = useState<MapTiles>(tiles);
  useEffect(() => setMode(tiles), [tiles]);
  const [trails, setTrails] = useState(false);
  useEffect(() => setTrails(trailsDefault), [trailsDefault]);
  const trailsOn = trails && (theme === "dark" || allowTrailsInLight);
  const trailsRef = useRef(trailsOn);
  trailsRef.current = trailsOn;
  const liveRef = useRef(liveMarker);
  liveRef.current = liveMarker;
  useEffect(() => {
    const el = marker.current?.getElement();
    if (el) el.dataset.live = liveMarker ? "true" : "false";
  }, [liveMarker]);
  const ghostRef = useRef(ghost);
  ghostRef.current = ghost;
  const gapRef = useRef(onGhostGap);
  gapRef.current = onGhostGap;
  const tonesRef = useRef(trailTones);
  tonesRef.current = trailTones;
  const [info, setInfo] = useState<MapInfo | null>(null);
  const keep = useRef<{ center: [number, number]; zoom: number; bearing: number; pitch: number } | null>(null);
  const clockRef = useRef<Clock | undefined>(clock);
  const sceneStatus = useRef(onSceneStatus);
  sceneStatus.current = onSceneStatus;
  const onSpotRef = useRef(onSpot);
  onSpotRef.current=onSpot;
  const replay=useRef({hideReplayCar,avoidTrackGaps,replayFollow,snapReplay});
  replay.current={hideReplayCar,avoidTrackGaps,replayFollow,snapReplay};
  clockRef.current = clock;
  const flyViewRef = useRef(flyView);
  flyViewRef.current = flyView;
  const hasTrack = !!track && track.t.length > 1;
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const shown = useRef<LngLat | null>(null);
  const raf = useRef(0);
  const ml = useRef<typeof import("maplibre-gl") | null>(null);
  const [detached, setDetached] = useState(false);
  const detachedRef = useRef(false);
  const camBearing = useRef(0);
  const replayHeading = useRef<number | null>(null);
  const drawing = useRef(true);
  const initialRouteFit = useRef(false);
  const flyRef = useRef(false);
  flyRef.current = fly;
  const [ready, setReady] = useState(false);
  const [tileError, setTileError] = useState(false);

  // Create the map once; the style is swapped when the theme or tile choice changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: created once, updated by the effects below
  useEffect(() => {
    let dead = false;
    (async () => {
      const [lib, mapInfo] = await Promise.all([import("maplibre-gl"), mode === "local" || mode === "satellite" || trailsOn ? getInfo() : null]);
      if (dead || !box.current) return;
      if (mapInfo) setInfo(mapInfo);
      ml.current = lib;
      // The worker file is served from this site (copied into public/ at build time by scripts/copy-map-worker.mjs).
      lib.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
      const m = new lib.Map({
        container: box.current,
        style: styleFor(mode, theme, mapInfo, window.location.origin, trailsOn, artLook, globe) as never,
        center: keep.current?.center ?? (car ? [car.lon, car.lat] : [0.006, 0.006]),
        zoom: keep.current?.zoom ?? (car ? (zoom ?? 15.5) : 10),
        bearing: keep.current?.bearing ?? 0,
        pitch: keep.current?.pitch ?? 0,
        maxZoom: 19.5,
        maxPitch: 75,
        attributionControl: { compact: true },
        cooperativeGestures: false,
      });
      m.addControl(new lib.NavigationControl({ showCompass: false }), "top-right");
      m.on("dragstart", () => {
        detachedRef.current = true;
        setDetached(true);
      });
      m.on("error", (e) => {
        if ((e as { sourceId?: string }).sourceId === "osm") {
          setTileError(true);
          sceneStatus.current?.("unavailable");
        }
      });
      m.on("load", () => {
        if (sceneStatus.current) {
          if (mode === "none" || ((mode === "local" || mode === "satellite") && !mapInfo?.roads)) sceneStatus.current("unavailable");
          else m.once("idle", () => sceneStatus.current?.("ready"));
        }
        // A small map keeps its credit line folded to the "i" until tapped.
        if (box.current && box.current.clientHeight < 400) { const at = box.current.querySelector(".maplibregl-ctrl-attrib"); at?.classList.remove("maplibregl-compact-show"); at?.removeAttribute("open"); }
        m.addSource("path", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [] } } });
        m.addLayer({ id: "path", type: "line", source: "path", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": COLORS[theme].line, "line-width": 4, "line-opacity": 0.9 } });
        m.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "c"], "line-width": 5 } });
        m.addSource("heat", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({
          id: "heat",
          type: "heatmap",
          source: "heat",
          paint: {
            "heatmap-weight": ["interpolate", ["linear"], ["get", "n"], 1, 0.15, 60, 1],
            "heatmap-intensity": 1.1,
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 8, 6, 14, 18],
            "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(216,194,157,0)", 0.2, "rgba(157,184,217,0.35)", 0.5, "rgba(216,194,157,0.7)", 1, "rgba(255,246,225,1)"],
            "heatmap-opacity": 0.9,
          },
        });
        m.addSource("spots", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({
          id: "spots",
          type: "circle",
          source: "spots",
          paint: { "circle-radius": ["interpolate", ["linear"], ["get", "size"], 0, 7, 1, 26], "circle-color": ["coalesce", ["get", "color"], COLORS[theme].dot], "circle-opacity": 0.65, "circle-stroke-width": 2, "circle-stroke-color": COLORS[theme].ring },
        });
        m.on("click", "spots", (e) => {
          const f = e.features?.[0];
          if (!f) return;
          const p = f.properties as { title: string; lines: string };
          if(onSpotRef.current) { onSpotRef.current(p.title); return; }
          const box = document.createElement("div");
          box.style.cssText = "font:14px system-ui;color:#1b1b1d;max-width:220px";
          const h = document.createElement("strong");
          h.textContent = p.title;
          box.appendChild(h);
          for (const l of JSON.parse(p.lines) as string[]) {
            const d = document.createElement("div");
            d.textContent = l;
            box.appendChild(d);
          }
          new lib.Popup({ closeButton: true }).setLngLat((f.geometry as unknown as { coordinates: [number, number] }).coordinates).setDOMContent(box).addTo(m);
        });
        m.on("mouseenter", "spots", () => (m.getCanvas().style.cursor = "pointer"));
        m.on("mouseleave", "spots", () => (m.getCanvas().style.cursor = ""));
        // Light Trails layers, empty until a replay fills them: finished trails (faded), the live trail, its bright comet tail and head.
        const line = (id: string, source: string, width: number, color: unknown, opacity: number, blur = 0) =>
          m.addLayer({ id, type: "line", source, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color as never, "line-width": width, "line-blur": blur, "line-opacity": opacity } });
        for (const s of ["tr-done", "tr-live", "tr-tail", "tr-head", "lights"]) m.addSource(s, { type: "geojson", data: EMPTY as never });
        line("tr-done-glow", "tr-done", 12, ["get", "c"], 0.14, 7);
        line("tr-done-mid", "tr-done", 4, ["get", "c"], 0.26);
        line("tr-done-core", "tr-done", 1.4, "#fff6e1", 0.35);
        line("tr-live-glow", "tr-live", 14, ["get", "c"], 0.4, 8);
        line("tr-live-mid", "tr-live", 5, ["get", "c"], 0.75);
        line("tr-live-core", "tr-live", 1.8, "#fff6e1", 0.95);
        line("tr-tail-glow", "tr-tail", 9, "#ffe9b8", 0.6, 4);
        line("tr-tail-core", "tr-tail", 2.6, "#ffffff", 1);
        m.addLayer({ id: "tr-head-glow", type: "circle", source: "tr-head", paint: { "circle-radius": 15, "circle-color": "#ffe9b8", "circle-opacity": 0.3, "circle-blur": 1 } });
        m.addLayer({ id: "tr-head-dot", type: "circle", source: "tr-head", paint: { "circle-radius": 4.5, "circle-color": "#ffffff" } });
        m.addLayer({ id: "lights-glow", type: "circle", source: "lights", paint: { "circle-radius": 16, "circle-color": ["get", "c"], "circle-opacity": 0.3, "circle-blur": 1 } });
        m.addLayer({ id: "lights-dot", type: "circle", source: "lights", paint: { "circle-radius": 5, "circle-color": ["get", "c"], "circle-opacity": 0.95, "circle-blur": 0.3 } });
        m.addSource("range", { type: "geojson", data: EMPTY as never });
        m.addLayer({ id: "range-fill", type: "fill", source: "range", filter: ["==", ["get", "k"], "out"], paint: { "fill-color": "#d8c29d", "fill-opacity": 0.06 } });
        m.addLayer({ id: "range-out", type: "line", source: "range", filter: ["==", ["get", "k"], "out"], paint: { "line-color": "#d8c29d", "line-width": 1.5, "line-opacity": 0.6, "line-blur": 0.5 } });
        m.addLayer({ id: "range-back", type: "line", source: "range", filter: ["==", ["get", "k"], "back"], paint: { "line-color": "#d8c29d", "line-width": 1.2, "line-opacity": 0.5, "line-dasharray": [2, 3] } });
        m.addSource("car3d", { type: "geojson", data: EMPTY as never });
        m.addLayer({ id: "car3d", type: "fill-extrusion", source: "car3d", paint: { "fill-extrusion-color": ["get", "c"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": ["get", "b"] } });
        setReady(true);
      });
      map.current = m;
    })().catch((error) => {
      if (!dead) {
        console.error("Map initialization failed", error);
        setTileError(true);
      }
    });
    return () => {
      dead = true;
      cancelAnimationFrame(raf.current);
      marker.current?.remove();
      const old = map.current;
      if (old) keep.current = { center: old.getCenter().toArray() as [number, number], zoom: old.getZoom(), bearing: old.getBearing(), pitch: old.getPitch() };
      old?.remove();
      map.current = null;
      marker.current = null;
      setReady(false);
    };
  }, [mode, theme, trailsOn, artLook, globe]);

  // In Light Trails the drive being replayed is drawn up to the clock, so the whole-drive line stays hidden.
  useEffect(() => {
    const m = map.current;
    if (ready && m?.getLayer("path")) m.setLayoutProperty("path", "visibility", trailsOn && hasTrack ? "none" : "visible");
  }, [ready, trailsOn, hasTrack]);

  // E2: when a replay ends, ease out to fit every trail of the day.
  const fitRecap = useEffectEvent(() => {
    const m = map.current;
    const lib = ml.current;
    if (!m || !lib || !track || track.t.length < 2) return;
    detachedRef.current = true;
    const b = new lib.LngLatBounds([track.lon[0], track.lat[0]], [track.lon[0], track.lat[0]]);
    for (let i = 0; i < track.t.length; i += Math.max(1, Math.floor(track.t.length / 600))) b.extend([track.lon[i], track.lat[i]]);
    m.fitBounds(b, { padding: 70, maxZoom: 14, pitch: 0, bearing: 0, duration: 1400 });
  });
  useEffect(() => {
    if (recapKey && ready) fitRecap();
  }, [recapKey, ready]);

  // G2 (6), the atlas: in Light Trails the heat map becomes fine gold trails, brighter where a road was driven more often.
  useEffect(() => {
    const m = map.current;
    if (!ready || !m?.getLayer("heat")) return;
    if (trailsOn) {
      m.setPaintProperty("heat", "heatmap-radius", ["interpolate", ["linear"], ["zoom"], 8, 1.6, 14, 6]);
      m.setPaintProperty("heat", "heatmap-intensity", 1.8);
      m.setPaintProperty("heat", "heatmap-color", ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(216,194,157,0)", 0.15, "rgba(216,194,157,0.35)", 0.5, "rgba(233,190,110,0.8)", 1, "rgba(255,246,225,1)"]);
    } else {
      m.setPaintProperty("heat", "heatmap-radius", ["interpolate", ["linear"], ["zoom"], 8, 6, 14, 18]);
      m.setPaintProperty("heat", "heatmap-intensity", 1.1);
      m.setPaintProperty("heat", "heatmap-color", ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(216,194,157,0)", 0.2, "rgba(157,184,217,0.35)", 0.5, "rgba(216,194,157,0.7)", 1, "rgba(255,246,225,1)"]);
    }
  }, [ready, trailsOn]);

  const carLon = car?.lon;
  const carLat = car?.lat;
  const carHeading = car?.heading;
  const carDriving = car?.driving;
  const km = rangeRing?.km;
  // G3 (10): the range rings follow the car and are redrawn when the range changes.
  useEffect(() => {
    const m = map.current;
    const src = m?.getSource("range") as { setData: (d: unknown) => void } | undefined;
    if (!ready || !src) return;
    const at: LngLat | null = carLon == null || carLat == null ? null : [carLon, carLat];
    // Not `return src.setData(...)`: newer MapLibre returns a Promise, which React would treat as the cleanup function.
    if (km == null || !at || !(km > 1)) {
      src.setData(EMPTY);
      return;
    }
    const ring = (km: number, k: string) => ({
      type: "Feature",
      properties: { k },
      geometry: {
        type: "Polygon",
        coordinates: [
          Array.from({ length: 73 }, (_, i) => {
            const a = (i * 5 * Math.PI) / 180;
            return [at[0] + (km * 1000 * Math.sin(a)) / (111320 * Math.cos(at[1] * RAD)), at[1] + (km * 1000 * Math.cos(a)) / 111320] as LngLat;
          }),
        ],
      },
    });
    src.setData({ type: "FeatureCollection", features: [ring(km, "out"), ring(km / 2, "back")] });
  }, [ready, km, carLon, carLat]);

  // Path of the current drive.
  useEffect(() => {
    if (!ready || !map.current) return;
    const src = map.current.getSource("path") as { setData: (d: unknown) => void } | undefined;
    src?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: path ?? [] } });
  }, [path, ready]);

  useEffect(() => {
    const element = box.current;
    if (!element || !ready) return;
    const observer = new ResizeObserver(([entry]) => {
      drawing.current = !!entry.contentRect.width && !!entry.contentRect.height;
      if (drawing.current) map.current?.resize();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready]);

  const fitRoute = useEffectEvent(() => {
    const m = map.current;
    const lib = ml.current;
    const coordinates = route?.coords.filter((point) => point.every(Number.isFinite));
    if (!m || !lib || !coordinates?.length) return;
    const bounds = new lib.LngLatBounds(coordinates[0], coordinates[0]);
    for (const point of coordinates) bounds.extend(point);
    m.stop().fitBounds(bounds, { padding: 40, duration: 0, maxZoom: 16, pitch: 0, bearing: 0 });
  });

  useEffect(() => {
    if (fitRequest && ready) fitRoute();
  }, [fitRequest, ready]);

  useEffect(() => {
    const m = map.current;
    const lib = ml.current;
    if (!ready || !m || !lib) return;
    const src = m.getSource("route") as { setData: (data: unknown) => void } | undefined;
    const features = route?.coords.slice(1).flatMap((point, i) => {
      const previous = route.coords[i];
      if (route.breakBefore?.[i + 1] || !point.every(Number.isFinite) || !previous.every(Number.isFinite)) return [];
      return [{
        type: "Feature",
        properties: { c: route.colors[i + 1] ?? route.colors[i] ?? "#d8c29d" },
        geometry: { type: "LineString", coordinates: [previous, point] },
      }];
    }) ?? [];
    src?.setData({ type: "FeatureCollection", features });
    const points = route?.coords.filter((point) => point.every(Number.isFinite));
    if (!points?.length) {
      initialRouteFit.current = false;
      return;
    }
    if (!initialRouteFit.current) {
      initialRouteFit.current = true;
      fitRoute();
    }
    const dot = (point: LngLat, fill: string) => {
      const el = document.createElement("div");
      el.style.cssText = `width:14px;height:14px;border-radius:50%;background:${fill};border:3px solid ${COLORS[theme].ring}`;
      return new lib.Marker({ element: el }).setLngLat(point).addTo(m);
    };
    const first = dot(points[0], "#9cc5a1");
    const last = points.length > 1 ? dot(points[points.length - 1], COLORS[theme].dot) : null;
    return () => {
      first.remove();
      last?.remove();
    };
  }, [route, ready, theme]);

  // Spots (item 67).
  useEffect(() => {
    const m = map.current;
    const lib = ml.current;
    if (!ready || !m || !lib) return;
    const src = m.getSource("spots") as { setData: (d: unknown) => void } | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: (spots ?? []).map((s) => ({ type: "Feature", properties: { size: s.size, title: s.title, lines: JSON.stringify(s.lines), ...(s.color ? { color: s.color } : {}) }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } })),
    });
    if (spots?.length && fitOverlays) {
      const b = new lib.LngLatBounds([spots[0].lon, spots[0].lat], [spots[0].lon, spots[0].lat]);
      for (const s of spots) b.extend([s.lon, s.lat]);
      m.fitBounds(b, { padding: 60, duration: 0, maxZoom: 12 });
    }
  }, [spots, ready, fitOverlays]);

  // Heat map cells.
  useEffect(() => {
    const m = map.current;
    const lib = ml.current;
    if (!ready || !m || !lib) return;
    const src = m.getSource("heat") as { setData: (d: unknown) => void } | undefined;
    src?.setData({ type: "FeatureCollection", features: (heat ?? []).map((h) => ({ type: "Feature", properties: { n: h.n }, geometry: { type: "Point", coordinates: [h.lon, h.lat] } })) });
    if (heat?.length && fitOverlays) {
      const b = new lib.LngLatBounds([heat[0].lon, heat[0].lat], [heat[0].lon, heat[0].lat]);
      for (const h of heat) b.extend([h.lon, h.lat]);
      m.fitBounds(b, { padding: 40, duration: 0, maxZoom: 13 });
    }
  }, [heat, ready, fitOverlays]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: changing base map modes resets the camera.
  useEffect(()=>{
    if(ready && pitch!==undefined) map.current?.setPitch(pitch);
  },[ready,pitch,mode]);

  // The car marker glides to each new position over about a second.
  useEffect(() => {
    const m = map.current;
    const lib = ml.current;
    if (!ready || !m || !lib || carLon == null || carLat == null) return;
    if (!marker.current) {
      marker.current = new lib.Marker({ element: arrow(carHeading != null || carDriving === true, theme, liveRef.current), rotationAlignment: "map" }).setLngLat([carLon, carLat]).addTo(m);
      shown.current = [carLon, carLat];
    }
    marker.current.setRotation(carHeading ?? 0);
    const from = shown.current ?? [carLon, carLat];
    const to: LngLat = [carLon, carLat];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    cancelAnimationFrame(raf.current);
    const step = (now: number) => {
      const k = reduce ? 1 : Math.min(1, (now - t0) / 900);
      const e = 1 - (1 - k) ** 3;
      const cur: LngLat = [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e];
      shown.current = cur;
      marker.current?.setLngLat(cur);
      if (flyRef.current) {
        // Turn toward the direction of travel a little each frame, the short way round, so corners ease.
        const want = carHeading ?? camBearing.current;
        const d = ((want - camBearing.current + 540) % 360) - 180;
        camBearing.current = (camBearing.current + d * 0.08 + 360) % 360;
        m.jumpTo({ center: cur, bearing: camBearing.current, pitch: 60 });
      } else if (follow && !detachedRef.current) m.jumpTo({ center: cur });
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [carLon, carLat, carHeading, carDriving, ready, follow, theme]);

  // Fly along on: come in tilted and close. Off: back to a flat, north-up map.
  const initialBearing = useEffectEvent(() => carHeading ?? 0);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || hasTrack) return;
    if (fly) {
      camBearing.current = initialBearing();
      m.easeTo({ pitch: 60, bearing: camBearing.current, zoom: 16.3, center: shown.current ?? undefined, duration: 900 });
    } else {
      m.easeTo({ pitch: 0, bearing: 0, duration: 700 });
    }
  }, [fly, ready, hasTrack]);

  // Replay of a finished drive. The car moves every frame between the saved points, so it rounds each corner
  // instead of jumping. In 3D view the camera rides behind and above it and turns as the car turns.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reads the clock and the 3D switch through refs every frame
  useEffect(() => {
    const m = map.current;
    const lib = ml.current;
    if (!ready || !m || !lib || !track || track.t.length < 2) return;
    const { t, lon, lat } = track;
    const n = t.length;
    const end = t[n - 1];
    const gaps = track.gaps ?? recordingGaps(t);
    const at = (sec: number) => trackPosition(track, gaps, Math.max(t[0], Math.min(end, sec)));
    const src = m.getSource("car3d") as { setData: (d: unknown) => void } | undefined;
    const sink = (id: string) => m.getSource(id) as { setData: (d: unknown) => void } | undefined;
    const doneSrc = sink("tr-done");
    const liveSrc = sink("tr-live");
    const tailSrc = sink("tr-tail");
    const headSrc = sink("tr-head");
    const lightSrc = sink("lights");
    // Light Trails: the day's track split into drives wherever it jumps by five minutes or more, each with its colour.
    const pieces: { i0: number; i1: number; t0: number; t1: number; c: string }[] = [];
    {
      let s0 = 0;
      for (let i = 1; i <= n; i++) {
        if (i === n || gapAt(gaps, (t[i] + t[i - 1]) / 2) || !Number.isFinite(lon[i]) || !Number.isFinite(lat[i])) {
          if (i - 1 > s0) {
            const mid = (t[s0] + t[i - 1]) / 2;
            pieces.push({ i0: s0, i1: i - 1, t0: t[s0], t1: t[i - 1], c: tonesRef.current?.find((x) => mid >= x.start && mid <= x.end)?.color ?? TRAIL });
          }
          s0 = i;
        }
      }
    }
    const coordsOf = (a: number, b: number, extra?: LngLat) => {
      const out: LngLat[] = [];
      for (let i = a; i <= b; i++) out.push([lon[i], lat[i]]);
      if (extra) out.push(extra);
      return out;
    };
    const lastBefore = (sec: number) => sampleIndex(t, sec);
    let doneCount = -1;
    let liveAt = 0;
    let liveKey = "";
    let trailsDrawn = false;
    const clearTrails = () => {
      doneCount = -1;
      liveKey = "";
      for (const s of [doneSrc, liveSrc, tailSrc, headSrc, lightSrc]) s?.setData(EMPTY);
      trailsDrawn = false;
    };
    const updateTrails = (sec: number, pos: LngLat, now: number) => {
      trailsDrawn = true;
      const done = pieces.filter((p) => p.t1 <= sec);
      if (done.length !== doneCount) {
        doneCount = done.length;
        doneSrc?.setData({ type: "FeatureCollection", features: done.map((p) => ({ type: "Feature", properties: { c: p.c }, geometry: { type: "LineString", coordinates: coordsOf(p.i0, p.i1) } })) });
      }
      const live = pieces.find((p) => p.t0 <= sec && sec < p.t1);
      if (!live) {
        if (liveKey !== "none") {
          liveKey = "none";
          liveSrc?.setData(EMPTY);
          tailSrc?.setData(EMPTY);
          headSrc?.setData(EMPTY);
        }
        return;
      }
      if (now - liveAt < 90 && liveKey !== "none") return;
      liveAt = now;
      liveKey = "live";
      const j = Math.max(live.i0, Math.min(live.i1, lastBefore(sec)));
      const tailFrom = Math.max(live.i0, lastBefore(sec - 25));
      liveSrc?.setData({ type: "Feature", properties: { c: live.c }, geometry: { type: "LineString", coordinates: coordsOf(live.i0, j, pos) } });
      tailSrc?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coordsOf(tailFrom, j, pos) } });
      headSrc?.setData({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: pos } });
    };
    // G4 (13): the ghost is a translucent arrow marker that follows the same clock along an earlier run.
    let ghostMarker: Marker | null = null;
    let ghostGapAt = 0;
    const ghostAt = (g: Track, sec: number) => trackPosition(g, g.gaps ?? [], Math.max(g.t[0], Math.min(g.t[g.t.length - 1], sec)));
    const updateGhost = (sec: number, pos: LngLat, now: number) => {
      const g = ghostRef.current;
      if (!g || g.t.length < 2) {
        ghostMarker?.remove();
        ghostMarker = null;
        return;
      }
      const gp = ghostAt(g, sec);
      if (!gp) {
        ghostMarker?.remove();
        ghostMarker = null;
        return;
      }
      if (!ghostMarker) {
        const el = arrow(true, theme);
        el.style.opacity = "0.45";
        el.style.filter = "hue-rotate(160deg) saturate(1.4)";
        ghostMarker = new lib.Marker({ element: el, rotationAlignment: "map" }).setLngLat(gp).addTo(m);
      }
      const ga = ghostAt(g, sec - 1.2);
      const gb = ghostAt(g, sec + 1.2);
      ghostMarker.setLngLat(gp).setRotation(ga && gb && metres(ga, gb) > 3 ? bearingOf(ga, gb) : 0);
      // How far ahead or behind: when the ghost was nearest to where this car is now, against the clock.
      if (now - ghostGapAt > 400 && gapRef.current) {
        ghostGapAt = now;
        let best = 0;
        let bd = Infinity;
        for (let i = 0; i < g.t.length; i += 2) {
          const d = (g.lon[i] - pos[0]) ** 2 + (g.lat[i] - pos[1]) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        gapRef.current(g.t[best] - sec);
      }
    };
    let lt = clockRef.current?.rt ?? 0;
    let last = performance.now();
    let head = replayHeading.current;
    let revision = clockRef.current?.readRevision?.();
    let cam = m.getBearing();
    let flying = false;
    let enter = 1;
    let from = { pitch: 0, zoom: 15 };
    let drawn = "";
    let id = 0;
    if (!marker.current) marker.current = new lib.Marker({ element: arrow(true, theme), rotationAlignment: "map" }).setLngLat(at(lt) ?? m.getCenter()).addTo(m);
    const el = marker.current.getElement();

    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (document.hidden || !drawing.current) return;
      const c = clockRef.current ?? { rt: 0, playing: false, mult: 1 };
      let settled = false;
      const nextRevision = c.readRevision?.();
      const seeking = nextRevision !== revision;
      if (seeking) {
        revision = nextRevision;
        m.stop();
      }
      if (c.readTime) {
        const next = c.readTime(now);
        settled = !seeking && Math.abs(next - lt) < 0.001;
        lt = next;
      } else if(replay.current.snapReplay) lt=c.rt;
      else if (c.playing) {
        // Run on this clock, and lean gently toward the clock of the page so the two never drift apart.
        lt += dt * c.mult;
        const gap = c.rt + 0.05 * c.mult - lt;
        if (Math.abs(gap) > 0.6 * c.mult + 0.6) lt = c.rt;
        else lt += gap * 0.02;
      } else {
        settled = Math.abs(c.rt - lt) < 0.02;
        lt += (c.rt - lt) * Math.min(1, dt * 12);
      }
      lt = Math.max(0, Math.min(end, lt));
      const pos = at(lt);
      if (!pos) {
        el.style.display = "none";
        if (drawn) src?.setData(EMPTY);
        drawn = "";
        if (trailsDrawn) clearTrails();
        return;
      }
      updateGhost(lt, pos, now);
      if (trailsRef.current) updateTrails(lt, pos, now);
      else if (trailsDrawn) clearTrails();
      const a = at(lt - 1.2);
      const b = at(lt + 1.2);
      const quick = Math.max(1, c.mult / 4);
      if (a && b && metres(a, b) > 3) {
        const want = bearingOf(a, b);
        head = head == null || seeking ? want : (head + short(want - head) * Math.min(1, dt * 7 * quick) + 360) % 360;
      }
      const h = head ?? 0;

      const wantFly = flyRef.current;
      if (wantFly !== flying) {
        flying = wantFly;
        el.style.display = flying ? "none" : "";
        if (flying) {
          enter = 0;
          from = { pitch: m.getPitch(), zoom: m.getZoom() };
          cam = m.getBearing();
        } else {
          src?.setData(EMPTY);
          lightSrc?.setData(EMPTY);
          drawn = "";
          fitRoute();
        }
      }

      shown.current = pos;
      if (!flying) {
        el.style.display=replay.current.hideReplayCar?"none":"";
        marker.current?.setLngLat(pos).setRotation(h);
        if(replay.current.replayFollow && !replay.current.hideReplayCar) {
          shown.current=pos;
          const point = m.project(pos);
          const container = m.getContainer();
          const inside = Math.abs(point.x - container.clientWidth / 2) < container.clientWidth * 0.22
            && Math.abs(point.y - container.clientHeight / 2) < container.clientHeight * 0.22;
          if (!detachedRef.current && !inside) m.setCenter(pos);
        }
        return;
      }
      if (settled && enter >= 1) return;
      // Keep the car about the same size on screen at any zoom, never smaller than a real car.
      const mpp = (40075016.686 * Math.cos(pos[1] * RAD)) / (512 * 2 ** m.getZoom());
      const len = Math.max(4.7, 30 * mpp);
      const key = `${pos[0].toFixed(7)},${pos[1].toFixed(7)},${h.toFixed(1)},${len.toFixed(2)}`;
      if (key !== drawn) {
        drawn = key;
        src?.setData(flyViewRef.current?.hideCar ? EMPTY : carShape(pos, h, len));
        // Light Trails: white headlights in front, red taillights behind, as two small glows each.
        if (trailsRef.current) {
          const spot = (f: number, r: number, c: string) => ({ type: "Feature", properties: { c }, geometry: { type: "Point", coordinates: offset(pos, h, f * len, r * len) } });
          lightSrc?.setData({ type: "FeatureCollection", features: [spot(0.5, 0.14, "#fff3cf"), spot(0.5, -0.14, "#fff3cf"), spot(-0.5, 0.14, "#ff5a4a"), spot(-0.5, -0.14, "#ff5a4a")] });
        } else lightSrc?.setData(EMPTY);
      }
      // Paused and at rest: leave the camera alone so the map can be dragged and turned by hand.
      if (settled && enter >= 1) return;
      if (detachedRef.current) return;
      cam = seeking ? h : (cam + short(h - cam) * Math.min(1, dt * 2.4 * quick) + 360) % 360;
      enter = Math.min(1, enter + dt / 1.2);
      const e = 1 - (1 - enter) ** 3;
      const fv = flyViewRef.current;
      const pitch = enter < 1 ? from.pitch + ((fv?.pitch ?? 64) - from.pitch) * e : m.getPitch();
      // Look a little ahead of the car, so it sits in the lower part of the picture with the road in front of it.
      const ahead = ((m.getContainer().clientHeight * (fv?.ahead ?? 0.17) * mpp) / Math.max(0.3, Math.cos(pitch * RAD)));
      m.jumpTo({ center: offset(pos, cam, ahead), bearing: cam, ...(enter < 1 ? { pitch, zoom: from.zoom + ((fv?.zoom ?? 17.6) - from.zoom) * e } : {}) });
    };
    id = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(id);
      ghostMarker?.remove();
      src?.setData(EMPTY);
      try {
        clearTrails();
      } catch { /* The map may already have removed its overlays. */ }
      replayHeading.current = head;
      el.style.display = "";
    };
  }, [ready, track]);

  // Streets, then Satellite photos (when stored), then Light Trails (dark look; light theme only where allowed).
  const canTrails = theme === "dark" || allowTrailsInLight;
  const look: "streets" | "satellite" | "trails" = trailsOn ? "trails" : mode === "satellite" ? "satellite" : "streets";
  const lookName = (l: string) => (l === "trails" ? "Light Trails" : l === "satellite" ? "Satellite" : "Streets");
  function nextLook(): "streets" | "satellite" | "trails" {
    if (look === "trails") return "streets";
    if (look === "streets" && info?.sat) return "satellite";
    return canTrails ? "trails" : "streets";
  }
  function switchLook() {
    const n = nextLook();
    setTrails(n === "trails");
    if (n !== "trails") setMode(n === "satellite" ? "satellite" : "local");
  }

  function recentre() {
    detachedRef.current = false;
    setDetached(false);
    if (map.current && shown.current) map.current.jumpTo({ center: shown.current });
  }

  return (
    <div className={cn("relative overflow-hidden rounded-[12px] bg-surface-2", className)}>
      <div className="absolute inset-0">
        <div ref={box} role="img" aria-label={label} className="h-full w-full" />
      </div>
      {(tiles === "local" || tiles === "satellite") && info?.roads && (Boolean(info.sat) || canTrails) && (
        <button
          type="button"
          aria-label={`Map look: ${lookName(look)}. Switch to ${lookName(nextLook())}`}
          title={`${lookName(look)}. Tap for ${lookName(nextLook())}`}
          onClick={switchLook}
          className="press material absolute top-[84px] right-[10px] z-10 grid size-11 place-items-center rounded-[12px] text-text"
        >
          <Layers className="size-5" strokeWidth={1.75} aria-hidden />
        </button>
      )}
      {detached && (car !== null || replayFollow === true || fly === true) && (
        <Btn className="absolute top-14 left-3 z-10 bg-[var(--material)] backdrop-blur" onClick={recentre}>
          Recentre
        </Btn>
      )}
      {!artLook && !car && !route && !heat && !spots && !hasTrack && (
        <p className="t-footnote absolute inset-0 grid place-items-center px-6 text-center text-text-2">No position yet. The car shows here once TeslaMate has one.</p>
      )}
      {tileError && <p className="t-caption absolute bottom-3 left-3 right-3 z-10 rounded-[8px] bg-[var(--material)] px-3 py-2 text-text-2 backdrop-blur">Map tiles didn't load. Showing the route on a plain background.</p>}
    </div>
  );
}
