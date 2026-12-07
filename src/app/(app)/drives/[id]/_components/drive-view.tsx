"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { Box, Flag, ImagePlus, Pause, Play, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { toast } from "@/lib/toast";

import { Btn, Disclosure, InfoButton, KSlider, ProgressBar, RingGauge, Segmented, Sheet, SplitBar } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PosterButtons } from "@/components/poster-buttons";
import { FIELD_BOX } from "@/components/kit/fields";
import type { LngLat, MapTiles, Track } from "@/components/map/journal-map";
import { isDiscreetNow, motionAllowed, useDiscreet, useMotionAllowed } from "@/lib/motion-pref";
import { gapAt, gapBetween, type RecordingGap, sampleIndex } from "@/lib/replay";
import { useDriveTrack } from "@/lib/use-drive-track";
import { useElapsedPlayback } from "@/lib/use-elapsed-playback";
import { WorkspacePanel } from "../../../_components/workspace-panel";
import { LazyMap } from "@/components/map/lazy-map";
import { MatchPhoto } from "@/components/views/match-photo";
import type { DriveDetail } from "@/server/drive-data";

import { removePhoto, saveDriveNote } from "../../actions";
import { parseZones, trimTrack } from "@/lib/privacy-zones";

type Props = {
  autoplay?: boolean;
  /** Five figures for the phone strip, made on the server. */
  strip: string[][];
  detail: Pick<DriveDetail, "series" | "hasElevation" | "eff" | "speeds" | "cold" | "startBattery" | "endBattery">;
  summary: { id: number; km: number; minutes: number; whKm: number | null; temp: number | null; speedMax: number | null; powerMax: number | null; tag: string | null };
  note: string;
  photos: { id: number; filename: string }[];
  tiles: MapTiles;
  theme: "dark" | "light";
  /** G4 (13): the quickest earlier run between the same two places, when there is one. */
  best?: { id: number; minutes: number; km: number; whKm: number | null; when: string } | null;
  /** G5 (17): names for the poster; left out in privacy mode. */
  posterInfo?: { title: string; sub: string; from: string; to: string };
};

type Mode = "speed" | "power" | "battery";
const NO_GAPS: RecordingGap[] = [];
const MODES: { value: Mode; label: string }[] = [
  { value: "speed", label: "Speed" },
  { value: "power", label: "Power" },
  { value: "battery", label: "Battery" },
];

// Mist (low) to champagne (middle) to rose (high).
const STOPS = [
  [157, 184, 217],
  [216, 194, 157],
  [227, 154, 147],
];
function colorAt(k: number) {
  const x = Math.min(1, Math.max(0, k)) * 2;
  const i = Math.min(1, Math.floor(x));
  const f = x - i;
  const c = STOPS[i].map((v, j) => Math.round(v + (STOPS[i + 1][j] - v) * f));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const num = (v: number | null, d = 0, unit = "") => (v == null ? "–" : `${v.toFixed(d)}${unit}`);

export function DriveView({ autoplay = false, strip, detail, summary, note, photos, tiles, theme, best = null, posterInfo }: Props) {
  const { series: s } = detail;
  const n = s.t.length;
  const total = s.t[n - 1] ?? 0;
  const [mode, setMode] = useState<Mode>("speed");
  const discreet = useDiscreet();
  const [albumOpen, setAlbumOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [mult, setMult] = useState<"1" | "4" | "16">("1");
  const [fly, setFly] = useState(false);
  const [follow, setFollow] = useState(false);
  const [fitRequest, requestFit] = useState(0);
  const canFly = useMotionAllowed();
  const { position: rt, seek: setRt, readTime, readRevision } = useElapsedPlayback({
    running: playing && !discreet,
    end: total,
    rate: Number(mult),
    onFinish: () => setPlaying(false),
  });
  useEffect(() => {
    if (discreet) {
      setPlaying(false);
      setFly(false);
      setFollow(false);
      setAlbumOpen(false);
    }
  }, [discreet]);
  const pendingPlay = useRef(autoplay);
  useEffect(() => {
    if (!pendingPlay.current || !total) return;
    pendingPlay.current = false;
    if (document.documentElement.classList.contains("privacy") || !motionAllowed() || isDiscreetNow()) return;
    setPlaying(true);
  }, [total]);
  const thin = useMemo<Track>(() => ({ t: s.t, lon: s.lon, lat: s.lat, gaps: s.gaps }), [s]);
  const track = useDriveTrack(summary.id, thin, !discreet);
  const gaps = track.gaps ?? NO_GAPS;
  const idx = gapAt(gaps, rt) ? -1 : sampleIndex(s.t, rt, true);
  const clock = useMemo(() => ({ rt, playing: playing && !discreet, mult: Number(mult), readTime, readRevision }), [rt, playing, discreet, mult, readTime, readRevision]);
  const flying = fly && canFly && !discreet;

  function seek(value: number) {
    setPlaying(false);
    setRt(Math.max(0, Math.min(total, value)));
  }

  function step(delta: number) {
    const time = readTime();
    const index = sampleIndex(track.t, time, delta < 0);
    seek(track.t[Math.max(0, Math.min(track.t.length - 1, index + delta))] ?? 0);
  }

  // G4 (13): "Race my best" fetches the earlier run and drives a translucent second car along it on the same clock.
  const [race, setRace] = useState(false);
  const [ghost, setGhost] = useState<Track | null>(null);
  const [gap, setGap] = useState<number | null>(null);
  useEffect(() => {
    if (!race || !best || discreet) {
      setGhost(null);
      setGap(null);
      return;
    }
    let dead = false;
    fetch(`/api/drives/${best.id}/track`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Track | null) => !dead && j && j.t?.length > 1 && setGhost(j))
      .catch(() => { /* Keep the recorded drive usable without optional trace data. */ });
    return () => {
      dead = true;
    };
  }, [race, best, discreet]);
  const myKwh = summary.whKm != null ? (summary.whKm * summary.km) / 1000 : null;
  const bestKwh = best && best.whKm != null ? (best.whKm * best.km) / 1000 : null;

  const coords = useMemo<LngLat[]>(() => s.lon.map((lo, i) => [lo, s.lat[i]] as LngLat), [s.lon, s.lat]);
  const albumMarker = useMemo(() => {
    if (discreet || !photos.length) return undefined;
    const point = coords.find(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));
    return point ? [{ lon: point[0], lat: point[1], title: "Drive album", lines: ["Pinned at drive start. Photo locations were not recorded."], size: 8, color: "#a8c8e7" }] : undefined;
  }, [coords, discreet, photos.length]);
  const values = mode === "speed" ? s.speed : mode === "power" ? s.power : s.battery;
  const route = useMemo(() => {
    const nums = values.filter((v): v is number => v != null);
    const lo = nums.length ? Math.min(...nums) : 0;
    const hi = nums.length ? Math.max(...nums) : 1;
    return {
      coords,
      colors: values.map((value) => colorAt(value == null || hi === lo ? 0.5 : (value - lo) / (hi - lo))),
      breakBefore: s.t.map((time, i) => gapBetween(gaps, s.t[i - 1], time)),
      lo, hi,
    };
  }, [values, coords, s.t, gaps]);
  const unit = mode === "speed" ? "km/h" : mode === "power" ? "kW" : "%";

  const sp = detail.speeds;
  const pct = (v: number) => (sp.totalSec ? Math.round((v / sp.totalSec) * 100) : 0);
  const mins = (v: number) => `${Math.round(v / 60)} min`;

  const routeInfo = (
    <InfoButton title="Route and replay">
      <p>The route shows saved TeslaMate positions. Play from the fitted route, choose a playback speed or drag to a recorded moment. Follow and 3D view are optional. The line breaks where the recording has a gap.</p>
    </InfoButton>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Item 26 and 27: the route in colour, and a replay. On a phone the map runs edge to edge under the title. */}
      <WorkspacePanel id="replay" title="Drive replay" onMinimize={() => setPlaying(false)}>
        <div className="grid gap-3 p-3 md:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" disabled={discreet || total <= 0} aria-label={playing ? "Pause replay" : "Play replay"} onClick={() => {
              if (!playing && readTime() >= total) setRt(0);
              setPlaying(!playing);
            }}>
              {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
              {playing ? "Pause" : "Play"}
            </Btn>
            <Segmented label="Replay speed" value={mult} onChange={setMult} options={[{ value: "1", label: "1×" }, { value: "4", label: "4×" }, { value: "16", label: "16×" }]} className="w-[140px] shrink-0 md:w-[168px]" />
            <span className="ml-auto whitespace-nowrap text-sm tabular-nums text-text-2">{mmss(rt)} / {mmss(total)}</span>
          </div>
          {!discreet && <KSlider label="Replay position" value={Math.min(total, rt)} onChange={seek} min={0} max={Math.max(1, total)} step={0.1} disabled={total <= 0} haptics={false}
            valueText={`${mmss(rt)} of ${mmss(total)}${gapAt(gaps, rt) ? ", recording gap" : ""}`} />}
          <div className="flex flex-wrap items-center gap-2">
            <Btn disabled={discreet || !coords.length} onClick={() => { setFly(false); setFollow(false); requestFit((key) => key + 1); }}>Fit route</Btn>
            <Btn aria-pressed={follow} disabled={discreet || !canFly || total <= 0} onClick={() => { setFly(false); setFollow(!follow); }}>Follow</Btn>
            <Btn aria-pressed={flying} disabled={discreet || !canFly || total <= 0} onClick={() => { setFollow(false); setFly(!flying); }}><Box aria-hidden />3D view</Btn>
            {best && !discreet && <Btn aria-pressed={race} onClick={() => setRace(!race)}><Flag aria-hidden />Race my best</Btn>}
            {routeInfo}
          </div>
          <Segmented label="Colour the route by" value={mode} onChange={setMode} options={MODES} className="max-w-sm" />
        <div data-replay-map className="relative h-[clamp(220px,38dvh,440px)]">
          {discreet ? <p className="grid min-h-56 place-items-center bg-surface-2 text-text-2">Route hidden while Privacy or Demo is on.</p> :
            <LazyMap car={null} route={route} track={track} clock={clock} ghost={ghost} onGhostGap={setGap} follow={false}
              replayFollow={follow && canFly} fly={flying} fitRequest={fitRequest} tiles={tiles} theme={theme} spots={albumMarker}
              fitOverlays={false} onSpot={() => setAlbumOpen(true)} label="Map of this drive" className="size-full" />}
        </div>
        {albumMarker && <div className="mt-2 px-4 md:px-0"><Btn variant="secondary" onClick={() => setAlbumOpen(true)}>View photos pinned at drive start</Btn></div>}
        {!discreet && photos.length > 0 && <Sheet open={albumOpen} onOpenChange={setAlbumOpen} title="Drive album">
          <p className="mb-3 text-sm text-text-2">The album is pinned at drive start. The individual photo locations are not recorded.</p>
          <ul className="grid grid-cols-2 gap-2" data-private>
            {photos.map(({ id, filename }, index) => <li key={id}>
              {/* biome-ignore lint/performance/noImgElement: private original served by the local photo route */}
              <img src={`/api/photos/drive/${filename}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" alt={`Attachment ${index + 1} for this drive`} />
            </li>)}
          </ul>
        </Sheet>}
        <div className="t-caption mt-2 flex items-center gap-2 text-text-2 max-md:px-4">
          <span className="tabular-nums">
            {Math.round(route.lo)} {unit}
          </span>
          <span aria-hidden="true" className="h-2 flex-1 rounded-full" style={{ background: `linear-gradient(90deg, ${colorAt(0)}, ${colorAt(0.5)}, ${colorAt(1)})` }} />
          <span className="tabular-nums">
            {Math.round(route.hi)} {unit}
          </span>
        </div>
        {posterInfo && (
          <PosterButtons
            name={`drive-${summary.id}`}
            className="mt-3 flex flex-wrap gap-2 max-md:px-4"
            build={async () => {
              // Privacy zones: the poster's trail starts and ends at the edge of any zone it begins or ends in.
              const zones = parseZones(await fetch("/api/privacy-zones").then((r) => (r.ok ? r.json() : [])).catch(() => []));
              const shown = trimTrack(track, zones);
              return {
              title: posterInfo.title,
              privateTitle: "A drive",
              sub: posterInfo.sub,
              lines: [`${summary.km.toFixed(1)} km`, `${summary.minutes} min${summary.whKm != null ? ` · ${Math.round(summary.whKm)} Wh/km` : ""}`],
              route: shown.lat.length ? shown : null,
              places: [posterInfo.from, posterInfo.to],
            };
            }}
          />
        )}
        {race && best && (
          <p role="status" className="t-subhead mt-2 max-md:px-4">
            <span className="font-semibold">
              {gap == null ? "Press Replay to race" : Math.abs(gap) < 1 ? "Level with your best" : `${Math.round(Math.abs(gap))} s ${gap > 0 ? "ahead of" : "behind"} your best`}
            </span>
            <span className="text-text-2">
              {" "}
              · best run {best.when}, {best.minutes} min
              {myKwh != null && bestKwh != null ? `, this drive used ${Math.abs(myKwh - bestKwh).toFixed(1)} kWh ${myKwh <= bestKwh ? "less" : "more"}` : ""}
            </span>
          </p>
        )}
        {!discreet && <>
          {gaps.length > 0 && <p className="text-sm text-text-2">{gapAt(gaps, rt) ? "No recording at this moment" : "Recording gaps"} · {gaps.map(({ from, to }) => `${mmss(from)}–${mmss(to)}`).join(", ")}</p>}
          <div className="flex flex-wrap gap-2">
            <Btn disabled={!n || rt <= 0} onClick={() => step(-1)}>Previous point</Btn>
            <Btn disabled={!n || rt >= total} onClick={() => step(1)}>Next point</Btn>
          </div>
        </>}
        <dl className="mt-1 grid grid-cols-3 gap-3 max-md:px-4">
          {[
            ["Speed", num(discreet ? null : s.speed[idx], 0, " km/h")],
            ["Power", num(discreet ? null : s.power[idx], 0, " kW")],
            ["Battery", num(discreet ? null : s.battery[idx], 0, "%")],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="t-footnote text-text-2">{k}</dt>
              <dd className="t-headline tabular-nums md:t-title-2">{v}</dd>
            </div>
          ))}
        </dl>
        </div>
      </WorkspacePanel>

      {/* Phone: the five figures as one strip that scrolls sideways inside itself. */}
      <dl className="-mx-4 flex gap-6 overflow-x-auto px-4 py-1 md:hidden">
        {strip.map(([k, v]) => (
          <div key={k} className="shrink-0">
            <dt className="t-footnote text-text-2">{k}</dt>
            <dd className="t-headline whitespace-nowrap tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {/* Item 28: efficiency score. */}
      <Card
        title="Efficiency"
        info={
          <InfoButton
            title="Efficiency score"
            math={
              detail.eff
                ? [
                    { label: "This drive", value: `${Math.round(detail.eff.whKm)} Wh/km` },
                    { label: `Your usual at ${detail.eff.band}`, value: `${Math.round(detail.eff.usual)} Wh/km`, note: `from ${detail.eff.n} other drives, weighted by km` },
                    { op: "=", label: "Better than usual by", value: `${detail.eff.pctBetter.toFixed(1)}%` },
                    { label: "Score", value: `${detail.eff.score} of 100`, note: "50 means the same as usual; each 1% better adds 2.5 points" },
                  ]
                : undefined
            }
          >
            <p>Wh per km from the battery, against your own drives at the same outside temperature in 5 °C steps. It is a comparison with yourself, not with anyone else.</p>
          </InfoButton>
        }
      >
        {detail.eff ? (
          <div className="flex items-center gap-5">
            <RingGauge percent={detail.eff.score} tone={detail.eff.score >= 50 ? "good" : "warn"} size={96} stroke={9} label={`Efficiency score ${detail.eff.score} of 100`}>
              <span className="t-title-2 figure">{detail.eff.score}</span>
            </RingGauge>
            <div>
              <p className="t-title-2">
                {Math.abs(Math.round(detail.eff.pctBetter))}% {detail.eff.pctBetter >= 0 ? "better" : "worse"} than usual
              </p>
              <p className="t-subhead text-text-2">
                {Math.round(detail.eff.whKm)} Wh/km against your usual {Math.round(detail.eff.usual)} for {detail.eff.band}
              </p>
            </div>
          </div>
        ) : (
          <p className="t-subhead text-text-2">Not enough drives at this temperature yet, or this drive was too short to measure. It needs a drive of 3 km or more and 3 others in the same 5 °C band.</p>
        )}
      </Card>

      {/* Item 29: elevation and energy on the same time axis. */}
      {detail.hasElevation ? (
        <Card
          title="Elevation and power"
          info={
            <InfoButton title="Elevation and power">
              <p>Height above sea level along the drive, and the power the car used or recovered on the same clock. The line follows the replay.</p>
            </InfoButton>
          }
        >
          <TimeChart t={s.t} elevation={s.elevation} power={s.power} gaps={gaps} seconds={rt} playing={playing && !discreet} readTime={readTime} onPick={seek} />
          <Disclosure label="Show numbers" className="mt-1">
            <table className="t-subhead w-full tabular-nums">
              <thead className="t-footnote text-text-2">
                <tr className="border-b border-separator">
                  <th className="py-1 text-left font-normal">Time</th>
                  <th className="py-1 text-right font-normal">Elevation</th>
                  <th className="py-1 text-right font-normal">Power</th>
                </tr>
              </thead>
              <tbody>
                {s.t.filter((_, i) => i % Math.max(1, Math.floor(n / 12)) === 0).map((t, k) => {
                  const i = k * Math.max(1, Math.floor(n / 12));
                  return (
                    <tr key={t} className="border-b border-separator">
                      <td className="py-1">{mmss(t)}</td>
                      <td className="py-1 text-right">{num(s.elevation[i], 0, " m")}</td>
                      <td className="py-1 text-right">{num(s.power[i], 0, " kW")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Disclosure>
        </Card>
      ) : null}

      {/* Item 36: speed breakdown for this drive. */}
      <Card
        title="Speed"
        info={
          <InfoButton title="Speed breakdown">
            <p>Share of the drive's time stopped, under 50 km/h, 50 to 90 km/h and over 90 km/h, from the saved positions.</p>
          </InfoButton>
        }
      >
        <SplitBar
          parts={[
            { label: `Stopped ${pct(sp.stopped)}% (${mins(sp.stopped)})`, value: sp.stopped, tone: "muted" },
            { label: `Under 50 ${pct(sp.under50)}% (${mins(sp.under50)})`, value: sp.under50, tone: "info" },
            { label: `50 to 90 ${pct(sp.mid)}% (${mins(sp.mid)})`, value: sp.mid, tone: "accent" },
            { label: `Over 90 ${pct(sp.over90)}% (${mins(sp.over90)})`, value: sp.over90, tone: "warn" },
          ]}
        />
      </Card>

      {/* Item 37: cold-start cost. */}
      {detail.cold && (
        <Card
          title="Cold start"
          info={
            <InfoButton
              title="Cold-start cost"
              math={[
                { label: "First 10 minutes", value: `${Math.round(detail.cold.first10Wh)} Wh/km`, note: `over ${detail.cold.km10.toFixed(1)} km` },
                { label: "The rest of the drive", value: `${Math.round(detail.cold.restWh)} Wh/km` },
                { op: "=", label: "Extra in the first 10 minutes", value: `${Math.round(detail.cold.extraPct)}%` },
              ]}
            >
              <p>When a drive starts below 0 °C, the first minutes use more energy to warm the car and the battery. Power is added up over time, so this is an estimate.</p>
            </InfoButton>
          }
        >
          <p className="t-title-2">{Math.round(detail.cold.extraPct)}% more energy per km in the first 10 minutes</p>
          <ProgressBar className="mt-3" value={Math.min(1, detail.cold.restWh / Math.max(detail.cold.first10Wh, 1))} tone="warn" label="Rest of the drive as a share of the first 10 minutes" />
        </Card>
      )}

      <Notes id={summary.id} note={note} photos={photos} />
    </div>
  );
}

/** Item 38: a text note and photos on a drive. Photos are images up to 5 MB, kept in a Docker volume. */
function Notes({ id, note, photos }: { id: number; note: string; photos: { id: number; filename: string }[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveDriveNote, null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (state?.ok) toast.success("Saved");
  }, [state]);
  async function upload(file: File) {
    setBusy(true);
    const fd = new FormData();
    fd.set("file", file);
    try {
      const r = await fetch(`/api/photos/drive/${id}`, { method: "POST", body: fd });
      const j = (await r.json()) as { ok: boolean; message?: string };
      if (j.ok) {
        toast.success("Photo added");
        router.refresh();
      } else toast.error(j.message ?? "Couldn't add the photo.");
    } catch {
      toast.error("Couldn't add the photo.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card
      title="Notes and photos"
      info={
        <InfoButton title="Notes and photos">
          <p>A note for yourself about this drive. Photos must be images of 5 MB or less. They are stored on this PC in a Docker volume, not in the database, and are never sent anywhere.</p>
        </InfoButton>
      }
    >
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        <textarea name="body" rows={3} defaultValue={note} maxLength={4000} aria-label="Note about this drive" placeholder="Anything worth remembering about this drive?" className={`${FIELD_BOX} py-3`} />
        {state && !state.ok && (
          <p role="alert" className="t-footnote text-bad">
            {state.message}
          </p>
        )}
        <div>
          <Btn type="submit" disabled={pending}>
            Save note
          </Btn>
        </div>
      </form>
      <div className="mt-4 flex flex-wrap gap-3">
        {photos.map((p) => (
          <div key={p.id} className="relative">
            {/* biome-ignore lint/performance/noImgElement: private photo served by this app */}
            <img src={`/api/photos/drive/${p.filename}`} alt="Attached to this drive" className="size-24 rounded-[12px] object-cover" />
            <button
              type="button"
              aria-label="Remove photo"
              onClick={async () => {
                if (!window.confirm("Permanently remove this photo from the Journal?")) return;
                const r = await removePhoto("drive", p.id);
                if (r.ok) router.refresh();
                else toast.error(r.message);
              }}
              className="press absolute -top-2 -right-2 grid size-11 place-items-center rounded-full bg-surface-3"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
        <label className="press grid size-24 cursor-pointer place-items-center rounded-[12px] border border-dashed text-text-2 hover:bg-surface-2">
          <ImagePlus className="size-6" aria-hidden />
          <span className="sr-only">Add a photo</span>
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="mt-3"><MatchPhoto /></div>
    </Card>
  );
}

/** Elevation (area) and power (line) over the same clock, with a line that follows the replay and can be dragged. */
function TimeChart({ t, elevation, power, gaps, seconds, playing, readTime, onPick }: {
  t: number[]; elevation: (number | null)[]; power: (number | null)[]; gaps: RecordingGap[];
  seconds: number; playing: boolean; readTime: (stamp: number) => number; onPick: (sec: number) => void;
}) {
  const W = 640;
  const H = 180;
  const M = { l: 40, r: 40, t: 10, b: 22 };
  const total = t[t.length - 1] || 1;
  const el = elevation.filter((v): v is number => v != null);
  const pw = power.filter((v): v is number => v != null);
  const eMin = Math.min(...el);
  const eMax = Math.max(...el, eMin + 1);
  const pMin = Math.min(...pw, 0);
  const pMax = Math.max(...pw, 1);
  const x = (v: number) => M.l + (v / total) * (W - M.l - M.r);
  const cursor = useRef<SVGLineElement>(null);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    function draw(stamp: number) {
      const position = String(40 + Math.min(total, readTime(stamp)) / total * 560);
      cursor.current?.setAttribute("x1", position);
      cursor.current?.setAttribute("x2", position);
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [playing, readTime, total]);
  const ye = (v: number) => M.t + (1 - (v - eMin) / (eMax - eMin)) * (H - M.t - M.b);
  const yp = (v: number) => M.t + (1 - (v - pMin) / (pMax - pMin)) * (H - M.t - M.b);
  const line = (vals: (number | null)[], y: (v: number) => number) => vals.map((v, i) => (v == null ? "" : `${i && vals[i - 1] != null && !gapBetween(gaps, t[i - 1], t[i]) ? "L" : "M"}${x(t[i]).toFixed(1)} ${y(v).toFixed(1)}`)).join("");
  const area = `${line(elevation, ye)} L${x(total)} ${H - M.b} L${x(0)} ${H - M.b} Z`;
  const pick = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onPick(Math.max(0, Math.min(total, ((e.clientX - r.left) / r.width) * total)));
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full touch-pan-y" role="img" aria-label="Elevation and power over the drive">
      {gaps.length === 0 && <path d={area} fill="var(--info)" fillOpacity={0.15} />}
      <path d={line(elevation, ye)} fill="none" stroke="var(--info)" strokeWidth={1.5} />
      <path d={line(power, yp)} fill="none" stroke="var(--accent)" strokeWidth={1.5} />
      <text x={M.l - 6} y={M.t + 8} textAnchor="end" fontSize="12" fill="var(--info)">{Math.round(eMax)} m</text>
      <text x={M.l - 6} y={H - M.b} textAnchor="end" fontSize="12" fill="var(--info)">{Math.round(eMin)} m</text>
      <text x={W - M.r + 6} y={M.t + 8} fontSize="12" fill="var(--accent)">{Math.round(pMax)} kW</text>
      <text x={W - M.r + 6} y={H - M.b} fontSize="12" fill="var(--accent)">{Math.round(pMin)} kW</text>
      <text x={M.l} y={H - 4} fontSize="12" fill="var(--text-3)">0:00</text>
      <text x={W - M.r} y={H - 4} textAnchor="end" fontSize="12" fill="var(--text-3)">{mmss(total)}</text>
      <line ref={cursor} x1={x(seconds)} x2={x(seconds)} y1={M.t} y2={H - M.b} stroke="var(--text)" strokeWidth={1} />
      <rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} fill="transparent" onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), pick(e))} onPointerMove={(e) => e.buttons > 0 && pick(e)} />
    </svg>
  );
}

