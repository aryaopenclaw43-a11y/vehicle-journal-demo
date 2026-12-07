"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { gapAt, sampleIndex } from "@/lib/replay";
import { useDriveTrack } from "@/lib/use-drive-track";
import { useElapsedPlayback } from "@/lib/use-elapsed-playback";
import { WorkspacePanel } from "../../../_components/workspace-panel";
import { ClipLayer } from "@/components/views/clip-layer";
import { LazyMap } from "@/components/map/lazy-map";
import type { MapTiles } from "@/components/map/journal-map";
import { useDiscreet, useMotionAllowed } from "@/lib/motion-pref";
import type { Series } from "@/server/drive-data";
import { cabinDaylight } from "../../../_views/cabin/lighting";

const glass = "M72 34 Q40 35 40 67 Q40 76 48 96 L146 310 Q157 336 183 336 L532 336 Q555 337 569 310 L673 93 Q680 78 680 66 Q676 36 642 34 L447 34 L434 53 Q437 56 433 70 L425 89 Q423 99 360 99 Q302 98 295 89 L288 66 Q286 56 288 55 L275 34 Z";
const SPEEDS = [1, 4, 10, 16, 30, 60] as const;
type Mult = (typeof SPEEDS)[number];

/** Bearing in degrees from one point to another (flat-earth, fine over a few hundred metres). */
const bearing = (lon0: number, lat0: number, lon1: number, lat1: number) => (Math.atan2((lon1 - lon0) * Math.cos((lat0 * Math.PI) / 180), lat1 - lat0) * 180) / Math.PI;
const metres = (lon0: number, lat0: number, lon1: number, lat1: number) => Math.hypot((lon1 - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180), (lat1 - lat0) * 110574);

/** The moments (seconds from the start) where the road turns by more than 45 degrees over about 30 metres: the "next turn" and "previous turn" jumps. */
function findTurns(t: number[], lon: number[], lat: number[]): number[] {
  const pts: { t: number; lon: number; lat: number }[] = [];
  let last: { lon: number; lat: number } | null = null;
  for (let i = 0; i < t.length; i++) {
    if (!last || metres(last.lon, last.lat, lon[i], lat[i]) >= 25) {
      pts.push({ t: t[i], lon: lon[i], lat: lat[i] });
      last = { lon: lon[i], lat: lat[i] };
    }
  }
  const turns: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = bearing(pts[i - 1].lon, pts[i - 1].lat, pts[i].lon, pts[i].lat);
    const b = bearing(pts[i].lon, pts[i].lat, pts[i + 1].lon, pts[i + 1].lat);
    const d = Math.abs(((b - a + 540) % 360) - 180);
    if (d > 45 && (turns.length === 0 || pts[i].t - turns[turns.length - 1] > 12)) turns.push(Math.max(0, pts[i].t - 6)); // a few seconds before the corner
  }
  return turns;
}

/**
 * Driver's Seat (work order 7, L1; work order 7 N): the recorded drive seen through the windshield of the S1 dashboard picture. The glass is the local map (the Light Trails
 * look), flown at eye height by the map's own replay driver, so the camera follows the saved track and turns with it. Along the bottom of the glass a head-up line
 * shows the saved speed, power (green while the car is regenerating), battery and the clock time of that moment. The mirror shows the road already driven.
 * Controls: play or pause (Space), 1x to 60x, arrow keys scrub (Shift for 30 s), previous and next turn, and a scrub bar with the speed drawn in it.
 * Not built: riding a drive that is still in progress (the saved samples only arrive after the drive ends), and the outside temperature (no saved temperature per sample).
 * With the map files missing, or motion off, the picture and a plain trail stay, as before.
 */
export function DriverSeat({ id, start, series, labels, tiles, theme }: { id: number; start: number; series: Series; labels: string[]; tiles: MapTiles; theme: "dark" | "light" }) {
  const motion = useMotionAllowed();
  const discreet = useDiscreet();
  const [playing, setPlaying] = useState(false);
  const [mult, setMult] = useState<Mult>(1);
  const [follow, setFollow] = useState(false);
  const end = series.t.at(-1) ?? 0;
  const active = playing && !discreet && end > 0;
  const { position: s, seek: setS, readTime, readRevision } = useElapsedPlayback({
    running: active, end, rate: mult, onFinish: () => setPlaying(false),
  });
  const track = useDriveTrack(id, series, !discreet);
  const gaps = useMemo(() => track.gaps ?? [], [track.gaps]);
  const sample = sampleIndex(series.t, s, true);
  const recorded = sample >= 0 && !gapAt(gaps, s);
  const light = cabinDaylight(start + s * 1000);
  const turns = useMemo(() => findTurns(track.t, track.lon, track.lat), [track]);

  useEffect(() => {
    if (discreet) {
      setPlaying(false);
      setFollow(false);
    }
  }, [discreet]);

  const jump = useCallback((to: number) => { setPlaying(false); setS(Math.max(0, Math.min(end, to))); }, [end, setS]);
  const nextTurn = () => jump(turns.find((t) => t > readTime() + 1) ?? end);
  const prevTurn = () => jump([...turns].reverse().find((t) => t < readTime() - 1) ?? 0);

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || discreet || !root.current?.contains(e.target as Node)) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [role=dialog]")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        jump(readTime() + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 30 : 5));
      } else if (e.key === " " && !(e.target instanceof Element && e.target.closest("button, a, input"))) {
        e.preventDefault();
        if (!playing && readTime() >= end) setS(0);
        setPlaying(!playing);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [jump, discreet, end, readTime, setS, playing]);

  const xs = series.lon.map((v) => v * 0.644), ys = series.lat;
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const w = Math.max(...xs) - minX, h = Math.max(...ys) - minY;
  const scale = 194 / Math.max(w, h, 0.00001);
  const xy = (i: number) => [360 + (xs[i] - minX - w / 2) * scale, 212 - (ys[i] - minY - h / 2) * scale];
  const trail = xs.map((_, i) => `${i === 0 || gaps.some((gap) => gap.from < series.t[i] && gap.to > series.t[i - 1]) ? "M" : "L"}${xy(i).join(",")}`).join(" ");
  const [x, y] = xy(sample);
  // The mirror: the part already driven as a tiny trail, fitted into the mirror's box (x 296 to 426, y 58 to 94 of the picture).
  const done = useMemo(() => {
    const n = sample + 1;
    if (n < 2) return "";
    const step = Math.max(1, Math.floor(n / 80));
    const idx: number[] = [];
    for (let i = 0; i < n; i += step) idx.push(i);
    idx.push(n - 1);
    const px = idx.map((i) => series.lon[i] * 0.644), py = idx.map((i) => series.lat[i]);
    const x0 = Math.min(...px), y0 = Math.min(...py), ww = Math.max(...px) - x0, hh = Math.max(...py) - y0;
    const k = 120 / Math.max(ww, hh, 0.00001);
    const k2 = Math.min(k, 30 / Math.max(hh, 0.00001) * (hh > 0 ? 1 : 1));
    const kk = Math.min(k, k2 || k);
    return px.map((v, i) => `${i === 0 || gaps.some((gap) => gap.from < series.t[idx[i]] && gap.to > series.t[idx[i - 1]]) ? "M" : "L"}${(361 + (v - x0 - ww / 2) * kk).toFixed(1)},${(76 - (py[i] - y0 - hh / 2) * kk).toFixed(1)}`).join(" ");
  }, [sample, series, gaps]);

  // The speed drawn in the scrub bar.
  const speedPath = useMemo(() => {
    const sp = series.speed;
    const top = Math.max(10, ...sp.map((v) => v ?? 0));
    const stepN = Math.max(1, Math.floor(series.t.length / 240));
    const out: string[] = [];
    let last = -1;
    for (let i = 0; i < series.t.length; i += stepN) {
      const value = sp[i];
      if (value == null) { last = -1; continue; }
      const disconnected = last < 0 || gaps.some((gap) => gap.from < series.t[i] && gap.to > series.t[last]);
      out.push(`${disconnected ? "M" : "L"}${((series.t[i] / Math.max(end, 1)) * 100).toFixed(2)},${(100 - value / top * 100).toFixed(1)}`);
      last = i;
    }
    return out.join(" ");
  }, [series, end, gaps]);

  const mapOn = tiles !== "none" && !discreet && end > 0;
  const clock = useMemo(() => ({ rt: s, playing: active, mult, readTime, readRevision }), [s, active, mult, readTime, readRevision]);
  const power = sample >= 0 ? series.power[sample] : null;
  const regen = recorded && power != null && power < 0;
  const clockTime = labels[sample] ?? "";
  const tint = light >= 1 ? null : light > 0.05 ? "rgba(255,150,70,0.30)" : "rgba(10,25,80,0.52)";

  return <WorkspacePanel id="seat-replay" title="Recorded drive" onMinimize={() => setPlaying(false)}>
    <div ref={root} className="grid min-w-0 gap-3 p-3 md:p-4">
    <div className="relative isolate aspect-[720/403] w-full overflow-hidden rounded-2xl border bg-black">
      <ClipLayer poster="/views/driver/s1-frame-1344.webp" smallPoster="/views/driver/s1-frame-720.webp" alt="Illustrated Model 3 dashboard and windshield" />
      {mapOn && (
        <div className="absolute inset-0 bg-surface-2" style={{ clipPath: "url(#seat-windshield)" }}>
          <LazyMap car={null} track={track} clock={clock} follow={false} fly={motion && follow} flyView={{ pitch: 76, zoom: 18.3, ahead: 0.02, hideCar: true }} tiles={tiles} theme={theme} artLook="orbit" label="The road ahead through the windshield" className="size-full" />
        </div>
      )}
      {mapOn && tint ? <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ clipPath: "url(#seat-windshield)", background: tint, mixBlendMode: "multiply" }} /> : null}
      <svg className="absolute inset-0 size-full" viewBox="0 0 720 403" aria-hidden="true">
        <defs><clipPath id="seat-windshield" clipPathUnits="objectBoundingBox"><path d={glass} transform="scale(0.001388888889 0.002481389578)" /></clipPath></defs>
        {!mapOn && <path d={glass} fill="var(--surface-2)" />}
        {!discreet && !mapOn && end > 0 && <g className="text-champagne" data-private="">
          <path d={trail} fill="none" stroke="currentColor" strokeWidth="3" opacity=".75" />
          {recorded && <circle cx={x} cy={y} r="6" fill="currentColor" />}
        </g>}
        {!discreet && end > 0 && <path d={done} fill="none" stroke="#e8c98f" strokeWidth="1.6" strokeLinecap="round" opacity=".9" data-private="" />}
      </svg>
      {!discreet && end > 0 && (
        <div aria-hidden="true" data-private="" className="pointer-events-none absolute inset-x-[12%] bottom-[24%] flex items-end justify-center gap-4 rounded-full bg-black/45 px-4 py-1 font-mono text-white backdrop-blur-sm sm:gap-6">
          <span className="text-xl font-semibold sm:text-3xl">{recorded && series.speed[sample] != null ? series.speed[sample] : "–"}<span className="ml-1 text-[0.6em] font-normal text-white/70">km/h</span></span>
          <span className={`text-xs sm:text-base ${regen ? "text-emerald-300" : "text-white/85"}`}>{recorded && power != null ? `${power > 0 ? "+" : ""}${Math.round(power)} kW${regen ? " regen" : ""}` : "– kW"}</span>
          <span className="text-xs text-white/85 sm:text-base">{recorded && series.battery[sample] != null ? `${Math.round(series.battery[sample] as number)}%` : "–%"}</span>
          <span className="text-xs text-white/70 sm:text-base">{clockTime}</span>
        </div>
      )}
    </div>
    {discreet ? <p>Recorded drives are hidden in Privacy and Demo.</p> : !(end > 0) ? <p>No position samples were saved for this drive.</p> : <div className="grid gap-2" data-private>
      <div className="relative">
        <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-8 w-full opacity-70" viewBox="0 0 100 100" preserveAspectRatio="none"><path d={speedPath} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" className="text-champagne" /></svg>
        <label className="grid gap-1 pt-6 text-sm">Recorded moment <input className="h-11 w-full accent-champagne" type="range" min="0" max={end} step="any" value={s} aria-valuetext={`${labels[sample]}${recorded && series.speed[sample] != null ? `, ${series.speed[sample]} km/h` : ""}`} onChange={(e) => jump(Number(e.target.value))} /></label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="min-h-11 rounded-xl border px-3" type="button" onClick={() => { if (readTime() >= end) setS(0); setPlaying(!active); }}>{active ? "Pause" : "Play"}</button>
        <button className="min-h-11 rounded-xl border px-3" type="button" disabled={!motion || !mapOn} aria-pressed={follow} onClick={() => setFollow(!follow)}>Follow</button>
        <button className="min-h-11 rounded-xl border px-3" type="button" onClick={prevTurn}>Previous turn</button>
        <button className="min-h-11 rounded-xl border px-3" type="button" onClick={nextTurn}>Next turn</button>
        <fieldset className="m-0 flex min-w-0 gap-1 border-0 p-0"><legend className="sr-only">Replay speed</legend>
          {SPEEDS.map((m) => <button key={m} type="button" aria-pressed={mult === m} className="min-h-11 min-w-11 rounded-xl border px-2 text-sm aria-pressed:border-champagne aria-pressed:bg-surface-2" onClick={() => setMult(m)}>{m}×</button>)}
        </fieldset>
      </div>
      {gaps.length > 0 && <p className="text-sm text-text-2">{recorded ? "Recording gaps are marked on the trace." : "No recording at this moment."}</p>}
      <p className="text-sm text-text-2">{labels[sample]} Demo region · {recorded && series.speed[sample] != null ? `${series.speed[sample]} km/h (saved)` : "Speed not recorded here"}{mapOn ? " · Left and right arrows scrub (Shift: 30 s), Space plays. The street scenery is drawn from the local map in the Light Trails look." : ""}</p>
      {tiles === "none" ? <p className="text-sm text-text-2">The map files are not available here, so the road is drawn as a plain trail.</p> : null}
    </div>}
    </div>
  </WorkspacePanel>;
}
