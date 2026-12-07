"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Film,
  Layers,
  Pause,
  ScrollText,
  X,
  Play,
} from "lucide-react";
import { InfoButton, Sheet } from "@/components/kit";
import { RingGauge } from "@/components/kit/anim-gauges";
import type { MapTiles, Track } from "@/components/map/journal-map";
import { LazyMap } from "@/components/map/lazy-map";
import { useLive } from "@/components/live/live-provider";
import { useElapsedPlayback } from "@/lib/use-elapsed-playback";
import { WorkspacePanel } from "../workspace-panel";
import { useDiscreet, useMotionOff } from "@/lib/motion-pref";
import { type CommandReplay, REPLAY_READY, REPLAY_STATE } from "@/lib/command-centre";
import { emptyTotals, kinds, offsetDay, type Timeline, type TimelineDay, validDay } from "@/lib/timeline";
import { parsePlainDate } from "@/lib/plain-dates";
import { useHistoricalDate } from "@/lib/use-historical-date";
import { usePrivacy } from "@/lib/motion-pref";

import { StoryColumn } from "./story-column";
import { EraMark } from "../time-rail";
import { LastYearGhostNote } from "../last-year-ghost";

type Place = {
  name: string;
  lat: number;
  lon: number;
  size: number;
  visits: number;
  parked: number;
  energy: number;
  cost: number;
  pickups: number;
  dropoffs: number;
  recent: { day: string; id: number }[];
  note: string;
};
type Spot = { lon: number; lat: number; size: number; title: string; lines: string[] };
type Heat = { lon: number; lat: number; n: number }[];
type Jump = { day: string; id: number; kind: string; label: string };
type Layer = "places" | "charging" | "heat" | "buildings" | "none";
const layers: { id: Layer; label: string }[] = [
  { id: "none", label: "Car only" },
  { id: "places", label: "Places" },
  { id: "charging", label: "Charging spots" },
  { id: "heat", label: "Drive heat map" },
  { id: "buildings", label: "3D buildings" },
];
const unit = (n: number, d = 0) => n.toLocaleString("en-CA", { minimumFractionDigits: d, maximumFractionDigits: d });
const clock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds / 60));
  const hour = Math.floor(total / 60) % 24;
  return `${hour % 12 || 12}:${String(total % 60).padStart(2, "0")} ${hour < 12 ? "a.m." : "p.m."}`;
};
const buttons =
  "press inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border bg-surface-2 px-2.5 text-sm font-medium disabled:opacity-40";
async function json<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Could not load Time Machine.");
  return response.json() as Promise<T>;
}

function segmentAt(timeline: Timeline | null, t: number) {
  return timeline?.segments.find((s) => t >= s.start && t < s.end) ?? timeline?.segments.at(-1);
}

export function TimeMachine({
  today,
  initialDay,
  initialJump,
  initialPlace,
  initialSeconds = null,
  tiles,
  theme,
  fallback,
  battery: storedBattery,
  jumps,
  commandReplay = false,
}: {
  today: string;
  initialDay: string;
  initialJump: { id: number; kind: string } | null;
  initialPlace: string | null;
  initialSeconds?: number | null;
  tiles: MapTiles;
  theme: "light" | "dark";
  fallback: { lat: number; lon: number; heading: number | null } | null;
  battery: number | null;
  jumps: Jump[];
  commandReplay?: boolean;
}) {
  const [day, setDay] = useState(initialDay);
  const [now, setNow] = useState(initialDay === today && !initialJump && !initialPlace && initialSeconds == null);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [days, setDays] = useState<TimelineDay[]>([]);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(240);
  const [panel, setPanel] = useState(1);
  const [layer, setLayer] = useState<Layer>("places");
  const [places, setPlaces] = useState<Place[]>([]);
  const [charging, setCharging] = useState<Spot[]>([]);
  const [heat, setHeat] = useState<Heat>([]);
  const [layerError, setLayerError] = useState("");
  const [selected, setSelected] = useState<string | null>(initialPlace);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [dateError, setDateError] = useState(false);
  const [dateWords, setDateWords] = useState("");
  const historicalDate = useHistoricalDate(dateWords, jumpOpen);
  const dateMessage = historicalDate && "message" in historicalDate ? historicalDate.message : null;
  const findingDate = historicalDate && "pending" in historicalDate;
  const [story, setStory] = useState(false);
  const [cinema, setCinema] = useState(false);
  const [recapKey, setRecapKey] = useState(0);
  const [recapCard, setRecapCard] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const cinemaBtn = useRef<HTMLButtonElement>(null);
  const [reduce, setReduce] = useState(false);
  const motionOff = useMotionOff();
  const privacy = usePrivacy();
  const discreet = useDiscreet();
  const [bookmarkDay, setBookmarkDay] = useState<{ day: string; marks: { id: number; seconds: number; note: string }[] } | null>(null);
  const bookmarks = !discreet && bookmarkDay?.day === day ? bookmarkDay.marks : [];
  useEffect(() => {
    if (discreet || (now && !jumpOpen)) return;
    const ctrl = new AbortController();
    void json<{ id: number; seconds: number; note: string }[]>(`/api/bookmarks?day=${day}`, ctrl.signal)
      .then((marks) => setBookmarkDay({ day, marks })).catch(() => { /* Bookmarks can be unavailable or the request can be cancelled. */ });
    return () => ctrl.abort();
  }, [day, discreet, now, jumpOpen]);
  const { snap } = useLive();
  const requestedJump = useRef(initialJump);
  const requestedSeconds = useRef(initialSeconds);
  const drag = useRef<number | null>(null);
  const dragged = useRef(false);
  const liveClock = useRef(0);
  const selectedDay = useRef<HTMLButtonElement | null>(null);


  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(preference.matches);
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);
  const still = reduce || motionOff;
  const advance = useCallback((position: number, elapsed: number, speed: number) => {
    if (!timeline) return position;
    let cursor = position;
    let remaining = elapsed;
    for (const segment of timeline.segments) {
      if (segment.end <= cursor) continue;
      const rate = segment.kind === "drive" || segment.kind === "charge" ? speed : Math.max(1440, speed);
      const wallTime = (segment.end - cursor) / rate;
      if (remaining <= wallTime) return cursor + remaining * rate;
      cursor = segment.end;
      remaining -= wallTime;
    }
    return Math.min(timeline.length, cursor + remaining * Math.max(1440, speed));
  }, [timeline]);
  const { position: seconds, seek: setSeconds, readTime, readRevision } = useElapsedPlayback({
    running: !!timeline && !now && playing && !discreet,
    end: timeline?.length ?? 90_000,
    rate,
    advance,
    onFinish: () => {
      setPlaying(false);
      setRecapKey((key) => key + 1);
      setRecapCard(true);
    },
  });
  useEffect(() => {
    if (discreet) setPlaying(false);
  }, [discreet]);


  // biome-ignore lint/correctness/useExhaustiveDependencies: Retry reloads the selected day even when its date is unchanged.
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setTimeline(null);
    setTrack(null);
    Promise.all([
      json<Timeline>(`/api/timeline/${day}`, controller.signal),
      json<Track>(`/api/timeline/${day}/track`, controller.signal),
    ])
      .then(([data, points]) => {
        if (controller.signal.aborted) return;
        setTimeline(data);
        setTrack(points);
        liveClock.current = performance.now();
        const jump = requestedJump.current;
        requestedJump.current = null;
        const target = jump
          ? data.segments.find((s) => (jump.kind === "drive" ? s.driveId === jump.id : s.chargeId === jump.id))
          : undefined;
        setSeconds(target?.start ?? requestedSeconds.current ?? (day === today ? data.now : 0));
        requestedSeconds.current = null;
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not load this day.");
      });
    return () => controller.abort();
  }, [day, retry, today, setSeconds]);
  useEffect(() => {
    if (!now || day !== today) return;
    const c = new AbortController();
    const poll = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      Promise.all([
        json<Timeline>(`/api/timeline/${day}`, c.signal),
        json<Track>(`/api/timeline/${day}/track`, c.signal),
      ])
        .then(([data, points]) => {
          if (c.signal.aborted) return;
          liveClock.current = performance.now();
          setTimeline(data);
          setTrack(points);
          setSeconds(data.now);
        })
        .catch(() => undefined);
    }, 75_000);
    return () => {
      c.abort();
      window.clearInterval(poll);
    };
  }, [now, day, today, setSeconds]);

  useEffect(() => {
    const c = new AbortController();
    json<TimelineDay[]>(`/api/timeline/days?from=${offsetDay(day, -13)}&to=${day}`, c.signal)
      .then(setDays)
      .catch(() => undefined);
    return () => c.abort();
  }, [day]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reposition the strip when its dates or the selected day change.
  useEffect(() => {
    const el = selectedDay.current;
    const parent = el?.parentElement;
    if (el && parent) parent.scrollLeft = Math.max(0, el.offsetLeft - parent.clientWidth + el.offsetWidth);
  }, [days, day]);
  useEffect(() => {
    if (
      layer === "none" ||
      layer === "buildings" ||
      (layer === "places" && places.length) ||
      (layer === "charging" && charging.length) ||
      (layer === "heat" && heat.length)
    )
      return;
    const c = new AbortController();
    setLayerError("");
    json<Place[] | Spot[] | Heat>(`/api/timeline/layer?view=${layer}`, c.signal)
      .then((data) => {
        if (c.signal.aborted) return;
        if (layer === "places") setPlaces(data as Place[]);
        if (layer === "charging") setCharging(data as Spot[]);
        if (layer === "heat") setHeat(data as Heat);
      })
      .catch(() => {
        if (!c.signal.aborted) setLayerError("Could not load this map layer.");
      });
    return () => c.abort();
  }, [layer, places.length, charging.length, heat.length]);

  useEffect(() => {
    if (!timeline || !now) return;
    const id = window.setInterval(
      () => setSeconds(Math.min(timeline.length, timeline.now + (performance.now() - liveClock.current) / 1000)),
      1000,
    );
    return () => window.clearInterval(id);
  }, [timeline, now, setSeconds]);

  // Cinema mode uses the browser's full screen where it can, so the sidebar and top bar go too; Esc leaves it either way.
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement && fullscreenUsed.current) {
        fullscreenUsed.current = false;
        setCinema(false);
        window.setTimeout(() => cinemaBtn.current?.focus(), 0);
      }
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const leaveCinema = useCallback(() => {
    setCinema(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    window.setTimeout(() => cinemaBtn.current?.focus(), 0);
  }, []);
  const fullscreenUsed = useRef(false);
  useEffect(() => {
    if (!cinema) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && leaveCinema();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [cinema, leaveCinema]);
  function enterCinema() {
    setCinema(true);
    setStory(false);
    fullscreenUsed.current = false;
    sectionRef.current?.requestFullscreen?.().then(() => (fullscreenUsed.current = true)).catch(() => undefined);
  }

  function changeDay(next: string, jump?: Jump) {
    if (!validDay(next) || next > today) return;
    setNow(false);
    setPlaying(false);
    setRecapCard(false);
    if (next === day && timeline) {
      const target = jump
        ? timeline.segments.find((s) => (jump.kind === "drive" ? s.driveId === jump.id : s.chargeId === jump.id))
        : undefined;
      setSeconds(target?.start ?? (next === today ? timeline.now : 0));
    } else {
      requestedJump.current = jump ?? null;
      setDay(next);
    }
  }
  function seek(t: number) {
    setRecapCard(false);
    setNow(false);
    setPlaying(false);
    setSeconds(Math.min(timeline?.length ?? 86400, Math.max(0, t)));
  }
  const lastRemoteSeek = useRef("");
  const applyCommandReplay = useEffectEvent((event: MessageEvent) => {
    if (discreet || event.source !== window.parent || event.origin !== location.origin ||
        event.data?.type !== REPLAY_STATE) return;
    const cmd: CommandReplay = event.data;
    if (typeof cmd.day !== "string" || !validDay(cmd.day) || cmd.day > today ||
        !Number.isInteger(cmd.seconds) || cmd.seconds < 0 || cmd.seconds >= 86_400 ||
        typeof cmd.seekId !== "string" || typeof cmd.playing !== "boolean") return;
    if (day !== cmd.day) {
      requestedJump.current = null;
      requestedSeconds.current = cmd.seconds;
      setDay(cmd.day);
    } else if (lastRemoteSeek.current !== cmd.seekId) {
      if (timeline) seek(cmd.seconds);
      else requestedSeconds.current = cmd.seconds;
    }
    lastRemoteSeek.current = cmd.seekId;
    setRecapCard(false);
    setNow(false);
    if (cmd.playing && !still && timeline && readTime() >= timeline.length) setSeconds(0);
    setPlaying(cmd.playing && !still);
  });
  useEffect(() => {
    if (!commandReplay || window.parent === window || discreet) return;
    const notify = (event: MessageEvent) => applyCommandReplay(event);
    window.addEventListener("message", notify);
    window.parent.postMessage({ type: REPLAY_READY }, location.origin);
    return () => window.removeEventListener("message", notify);
  }, [commandReplay, discreet]);

  function live() {
    if (day !== today) {
      requestedJump.current = null;
      setDay(today);
    } else if (timeline)
      setSeconds(Math.min(timeline.length, timeline.now + (performance.now() - liveClock.current) / 1000));
    setPlaying(false);
    setNow(true);
  }

  const value = (key: string) => {
    const raw = snap?.connected ? snap.values[key]?.value : undefined;
    return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
  };
  const lat = value("latitude"),
    lon = value("longitude");
  const segment = segmentAt(timeline, seconds);
  const realPlayback = playing && !discreet;
  const routeStart = segment?.kind === "drive" ? segment.start : undefined;
  const routeEnd = segment?.kind === "drive" ? segment.end : undefined;
  const path = useMemo(() => {
    if (now || !track || routeStart === undefined || routeEnd === undefined) return undefined;
    return track.t.flatMap((stamp, i) =>
      stamp >= routeStart && stamp <= routeEnd ? [[track.lon[i], track.lat[i]] as [number, number]] : [],
    );
  }, [now, track, routeStart, routeEnd]);
  const replayTrack = now ? null : track;
  const useTrack = (replayTrack?.t.length ?? 0) > 1;
  // Light Trails colours: Uber a warmer gold, family the family tone, everything else champagne.
  const trailTones = useMemo(
    () => (timeline?.segments ?? []).flatMap((x) => (x.kind === "drive" && (x.tag === "uber" || x.tag === "family") ? [{ start: x.start, end: x.end, color: x.tag === "uber" ? "#e9b45e" : "#c4abd6" }] : [])),
    [timeline],
  );
  const [followReplay, setFollowReplay] = useState(false);
  const clockRate = segment?.kind === "drive" || segment?.kind === "charge" ? rate : Math.max(1440, rate);
  const car = useTrack
    ? null
    : now && lat !== null && lon !== null
      ? { lat, lon, heading: value("heading"), driving: snap?.values.state?.value === "driving" }
      : now && fallback
        ? { ...fallback, driving: false }
        : null;
  const portion = segment ? Math.max(0, Math.min(1, (seconds - segment.start) / (segment.end - segment.start))) : 0;
  const pct = now
    ? (value("battery_level") ?? storedBattery)
    : segment?.startBattery != null && segment.endBattery != null
      ? segment.startBattery + (segment.endBattery - segment.startBattery) * portion
      : null;
  const past = seconds >= (timeline?.length ?? Infinity);
  const unassignedEarned = (timeline?.totals.uber ?? 0) - (timeline?.segments.at(-1)?.totals.uber ?? 0);
  const totals =
    segment && !past
      ? {
          km: segment.totals.km - segment.km * (1 - portion),
          kwh: segment.totals.kwh - segment.kwh * (1 - portion),
          cost: segment.totals.cost - segment.cost * (1 - portion),
          uber: segment.totals.uber - segment.uber * (1 - portion) + (now ? unassignedEarned : 0),
        }
      : (timeline?.totals ?? emptyTotals());
  const place = selected ? places.find((p) => p.name === selected) : null;
  const spots = useMemo(
    () =>
      privacy || realPlayback
        ? undefined
        : layer === "places"
          ? places.map((p) => ({ title: p.name, lat: p.lat, lon: p.lon, size: p.size, lines: [] }))
          : layer === "charging"
            ? charging
            : undefined,
    [layer, places, charging, privacy, realPlayback],
  );
  const state = now
    ? ((snap?.connected ? snap.values.state?.value : "Saved data") ?? "Waiting for live data")
    : segment
      ? kinds[segment.kind].label
      : "Loading";
  const detail = now
    ? value("speed") != null && state === "driving"
      ? `${unit(value("speed")!)} km/h`
      : value("charger_power") != null && state === "charging"
        ? `${unit(value("charger_power")!)} kW`
        : ""
    : segment?.kind === "drive" && segment.speed != null
      ? `${unit(segment.speed)} km/h average`
      : segment?.kind === "charge" && segment.power != null
        ? `${unit(segment.power, 1)} kW average`
        : segment?.place && !privacy
          ? segment.place
          : "";
  const statusPanel = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <RingGauge percent={pct ?? 0} size={48} stroke={4} label="Battery level">
          <span className="text-sm font-semibold">{pct == null ? "—" : `${unit(pct)}%`}</span>
        </RingGauge>
        <div>
          <strong className="capitalize">{state}</strong>
          {detail && <span className="block text-sm">{detail}</span>}
        </div>
        <InfoButton title="Car state and battery">
          {now
            ? "The live feed supplies current state, speed, charge power and battery where available."
            : "Battery is estimated between recorded endpoints. Speed and power are session averages."}
        </InfoButton>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span>{unit(totals.km, 1)} km</span>
        <span>{unit(totals.kwh, 1)} kWh</span>
        <span data-private>${unit(totals.uber, 2)} Uber</span>
        <span data-private>${unit(totals.cost, 2)} charging</span>
        <InfoButton title="Timeline totals">
          Distance, energy and cost are booked to the Demo region day each session started, as on Drives and Charging.
          Daily Uber entries accrue across tagged driving time, or appear in the day total without tagged drives.
        </InfoButton>
      </div>
    </div>
  );

  return (
    <WorkspacePanel id="time-machine" title="Time Machine" onMinimize={() => setPlaying(false)}>
    <section
      ref={sectionRef}
      className={`relative isolate overflow-hidden rounded-[22px] border bg-surface-1 ${cinema ? "cut-in h-dvh! rounded-none! border-0! md:h-dvh! [&:not(:fullscreen)]:fixed [&:not(:fullscreen)]:inset-0 [&:not(:fullscreen)]:z-[70]" : ""}`}
      aria-label="Drive map"
    >
      <div className={`flex flex-wrap items-center gap-2 border-b p-3 ${cinema ? "hidden" : ""}`}>
        <h2 className="mr-auto text-lg font-semibold">Drive map <span className="block text-xs font-normal text-text-2">{day}</span></h2>
        <label className="relative inline-flex items-center rounded-xl bg-surface-1 shadow">
          <Layers className="pointer-events-none absolute left-2 size-4" aria-hidden />
          <select
            aria-label="Map layer"
            className="min-h-11 appearance-none rounded-xl border bg-transparent pl-7 pr-3"
            value={layer}
            onChange={(e) => {
              setSelected(null);
              setLayer(e.target.value as Layer);
            }}
          >
            {layers.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={buttons} onClick={() => { setDateWords(""); setDateError(false); setJumpOpen(true); }}>
          <CalendarDays className="size-4" aria-hidden />
          Choose day or drive
        </button>
        <button type="button" className={buttons} aria-pressed={story} onClick={() => setStory((v) => !v)}>
          <ScrollText className="size-4" aria-hidden />
          Day history
        </button>
        <button type="button" ref={cinemaBtn} className={buttons} onClick={enterCinema}>
          <Film className="size-4" aria-hidden />
          Cinema
        </button>
        {!now && <button type="button" className={buttons} aria-pressed={followReplay} disabled={discreet || still} onClick={() => setFollowReplay(!followReplay)}>Follow</button>}
        {!now && realPlayback && segment?.kind !== "drive" && segment?.kind !== "charge" && <p className="text-sm text-text-2">Skipping idle time</p>}
        {layerError && (
          <p role="alert" className="rounded-xl bg-surface-1 px-2 py-1">
            {layerError}
          </p>
        )}
      </div>
      <div data-replay-map className={cinema ? "absolute inset-0" : "relative h-[clamp(260px,45dvh,510px)]"}>
      {!discreet ? (
        <LazyMap
          className="absolute inset-0 rounded-none"
          label="Recorded drives and places"
          tiles={layer === "buildings" ? "local" : tiles}
          theme={theme}
          car={car}
          track={replayTrack}
          trailTones={trailTones}
          liveMarker={now && !!snap?.connected}
          trailsDefault={cinema}
          allowTrailsInLight={cinema}
          recapKey={recapKey}
          path={path}
          clock={{ rt: seconds, playing: realPlayback, mult: clockRate, readTime, readRevision }}
          hideReplayCar={!now && segment?.kind === "gap"}
          avoidTrackGaps
          replayFollow={followReplay && !still}
          snapReplay={still}
          pitch={layer === "buildings" ? 52 : 0}
          spots={spots}
          heat={layer === "heat" ? heat : undefined}
          fitOverlays={false}
          onSpot={layer === "places" ? setSelected : undefined}
        />
      ) : (
        <div className="grid h-full place-items-center">Locations hidden by privacy mode.</div>
      )}
      </div>
      {place && !privacy && !cinema && (
        <div className="absolute left-3 right-14 top-[64px] z-20 max-h-[36%] overflow-auto rounded-2xl border bg-surface-1 p-3 shadow-lg md:left-auto md:right-14 md:w-72">
          <div className="flex items-center justify-between gap-2">
            <h2 className="t-headline">{place.name}</h2>
            <button type="button" onClick={() => setSelected(null)} className={buttons}>
              Close
            </button>
          </div>
          <p>
            {place.visits} visits · {unit(place.parked, 1)} h between recorded visits and departures
          </p>
          <p>
            {unit(place.energy, 1)} kWh added · <span className="money-amount">${unit(place.cost, 2)}</span>
          </p>
          <p>
            {place.pickups} Uber departures · {place.dropoffs} Uber arrivals
          </p>
          <InfoButton title="Place totals">
            Parked time pairs a recorded arrival with the next drive from the same place, for stays under seven days.
            Uber counts are from tagged drives.
          </InfoButton>
          <div className="flex flex-wrap gap-1">
            {place.recent.map((v) => (
              <button
                type="button"
                key={v.id}
                className={buttons}
                onClick={() => {
                  changeDay(v.day, { ...v, kind: "drive", label: "Visit" });
                  setSelected(null);
                }}
              >
                {v.day}
              </button>
            ))}
          </div>
          <Link href={place.note} className="inline-flex min-h-11 items-center text-champagne">
            Open vault note
          </Link>
        </div>
      )}
      <div className={`relative border-t bg-surface-1 ${cinema ? "hidden" : ""}`}>
        <button
          type="button"
          aria-label="Change timeline panel height"
          className="press flex min-h-11 w-full touch-none items-center justify-between gap-2 px-3 md:hidden"
          onPointerDown={(e) => {
            dragged.current = false;
            drag.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            const delta = e.clientY - (drag.current ?? e.clientY);
            drag.current = null;
            if (Math.abs(delta) > 24) {
              dragged.current = true;
              setPanel((n) => Math.max(0, Math.min(2, n + (delta < 0 ? 1 : -1))));
            }
          }}
          onPointerCancel={() => {
            drag.current = null;
            dragged.current = false;
          }}
          onClick={() => {
            if (!dragged.current) setPanel((n) => (n + 1) % 3);
            dragged.current = false;
          }}
        >
          <span className="capitalize">{state}</span>
          <span>
            {pct == null ? "—" : `${unit(pct)}%`} · {clock(seconds)}
          </span>
          {panel === 2 ? <ChevronDown className="size-5" aria-hidden /> : <ChevronUp className="size-5" aria-hidden />}
        </button>
        <div
          className={`${panel === 0 ? "hidden md:grid" : "grid"} max-h-[min(65dvh,480px)] gap-2 overflow-auto px-3 pb-3 md:max-h-[340px] md:p-4`}
        >
          {statusPanel}
          {story && timeline && (
            <div className="max-h-56 overflow-auto">
              <StoryColumn segments={timeline.segments} seconds={seconds} privacy={privacy} onSeek={seek} />
              {!privacy && timeline.segments.some((event) => event.kind === "drive" || event.kind === "charge") && (
                <div className="flex flex-wrap gap-x-4">
                  <Link href={`/mind/covers?before=${day}`} className="inline-flex min-h-11 items-center text-sm text-champagne underline">Daily cover</Link>
                  <Link href={`/print/postcard?day=${day}`} className="inline-flex min-h-11 items-center text-sm text-champagne underline">Make a postcard</Link>
                </div>
              )}
            </div>
          )}
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              className={buttons}
              aria-label="Previous day"
              onClick={() => changeDay(offsetDay(day, -1))}
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <div className="relative flex min-w-0 flex-1 gap-1 overflow-x-auto">
              {days.map((d) => (
                <button
                  type="button"
                  key={d.day}
                  ref={d.day === day ? selectedDay : undefined}
                  className={buttons}
                  aria-label={`${d.day}, ${unit(d.km, 1)} kilometres`}
                  aria-pressed={d.day === day}
                  onClick={() => changeDay(d.day)}
                >
                  <span className="grid justify-items-center gap-0.5">
                    <span>{d.day.slice(8)}</span>
                    <span className="h-1 rounded-full bg-champagne" style={{ width: Math.min(26, 3 + d.km / 2) }} />
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className={buttons}
              aria-label="Next day"
              disabled={day >= today}
              onClick={() => changeDay(offsetDay(day, 1))}
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
          <EraMark day={day} />
          {error ? (
            <div role="alert">
              {error}{" "}
              <button type="button" className={buttons} onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            </div>
          ) : !timeline ? (
            <p role="status">Loading recorded day…</p>
          ) : (
            <>
              <div className="relative flex h-11 items-center">
                {bookmarks.map((mark) => <Bookmark key={mark.id} aria-hidden="true"
                  className="pointer-events-none absolute top-0 size-3 -translate-x-1/2 fill-champagne text-champagne"
                  style={{ left: `${100 * Math.min(mark.seconds, timeline.length) / timeline.length}%` }} />)}
                <div
                  className="pointer-events-none absolute inset-x-0 flex h-2 overflow-hidden rounded-full"
                  aria-hidden
                >
                  {timeline.segments.map((s) => (
                    <span
                      key={s.start}
                      style={{
                        width: `${(100 * (s.end - s.start)) / timeline.length}%`,
                        background: kinds[s.kind].color,
                      }}
                    />
                  ))}
                </div>
                <input
                  type="range"
                  aria-label="Time of day"
                  aria-valuetext={clock(seconds)}
                  className="relative h-11 w-full cursor-ew-resize touch-none appearance-none bg-transparent accent-champagne"
                  min={0}
                  max={timeline.length}
                  step={1}
                  value={Math.round(seconds)}
                  onChange={(e) => seek(Number(e.target.value))}
                  onKeyDown={(e) => {
                    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
                      e.preventDefault();
                      seek(
                        seconds + (e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1) * (e.shiftKey ? 3600 : 60),
                      );
                    }
                  }}
                />
              </div>
              <div className="-mt-2 flex justify-between px-1 text-[10px] text-text-2" aria-hidden>
                <span>12 a.m.</span>
                <span>6 a.m.</span>
                <span>Noon</span>
                <span>6 p.m.</span>
                <span>12 a.m.</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button type="button" className={buttons} aria-pressed={now} onClick={live}>
                    Now
                  </button>
                  {still ? (
                    <>
                      <button type="button" className={buttons} onClick={() => seek(seconds - 300)}>
                        −5 min
                      </button>
                      <button type="button" className={buttons} onClick={() => seek(seconds + 300)}>
                        +5 min
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={buttons}
                        onClick={() => {
                          setNow(false);
                          if (past) setSeconds(0);
                          setPlaying((v) => !v);
                        }}
                      >
                        {realPlayback ? (
                          <Pause className="size-4" aria-hidden />
                        ) : (
                          <Play className="size-4" aria-hidden />
                        )}
                        {realPlayback ? "Pause" : "Play"}
                      </button>
                      <select
                        aria-label="Playback speed"
                        className={buttons}
                        value={rate}
                        onChange={(e) => setRate(Number(e.target.value))}
                      >
                        {[60, 240, 960].map((n) => (
                          <option key={n} value={n}>
                            {n}×
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
                <span className="text-sm tabular-nums">
                  {day} · {clock(seconds)}
                </span>
                {segment?.driveId && (
                  <Link className={buttons} href={`/drives/${segment.driveId}`}>
                    Open drive
                  </Link>
                )}
                {segment?.chargeId && (
                  <Link className={buttons} href={`/charging/${segment.chargeId}`}>
                    Open charge
                  </Link>
                )}
                <button
                  type="button"
                  className={`${buttons} hidden md:inline-flex`}
                  onClick={() => setPanel((n) => (n === 2 ? 1 : 2))}
                >
                  {panel === 2 ? "Hide segments" : "Day segments"}
                </button>
              </div>
              <section className="flex flex-wrap gap-x-3 gap-y-1 text-xs" aria-label="Timeline legend">
                {Object.values(kinds).map((k) => (
                  <span key={k.label}>
                    <span className="mr-1 inline-block size-2 rounded-full" style={{ background: k.color }} />
                    {k.label}
                  </span>
                ))}
              </section>
              {panel === 2 && (
                <ul className="grid gap-1">
                  {timeline.segments.map((s) => (
                    <li key={s.start}>
                      <button
                        type="button"
                        onClick={() => seek(s.start)}
                        className={`${buttons} w-full justify-between text-left`}
                      >
                        <span>
                          {clock(s.start)} · {kinds[s.kind].label}
                        </span>
                        {!privacy && s.place ? <span>{s.place}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
      <Sheet open={jumpOpen} onOpenChange={(open) => {
        setJumpOpen(open);
        if (!open) { setDateWords(""); setDateError(false); }
      }} title="Jump to">
        <div className="grid gap-2">
          <LastYearGhostNote />
          {!discreet && <>
            <Link className={buttons} href={`/mind/bookmarks?day=${day}&t=${Math.max(0, Math.min(86399, Math.round(seconds)))}`}>Bookmark this moment</Link>
            {bookmarks.map((mark) => <button key={mark.id} type="button" className={`${buttons} min-w-0 [overflow-wrap:anywhere]`} onClick={() => { seek(mark.seconds); setJumpOpen(false); }}>
              <Bookmark className="size-4 shrink-0" aria-hidden="true" /><span className="min-w-0">{clock(mark.seconds)} · {mark.note}</span>
            </button>)}
          </>}
          <form className="grid gap-2" onSubmit={(event) => {
            event.preventDefault();
            const date = historicalDate && "day" in historicalDate ? historicalDate.day : parsePlainDate(dateWords, today);
            if (!date) { setDateError(true); return; }
            changeDay(date);
            setDateWords("");
            setDateError(false);
            setJumpOpen(false);
          }}>
            <label className="grid gap-1">
              Date in words
              <input name="date-words" type="text" placeholder="For example, last Friday" value={dateWords} maxLength={100}
                aria-invalid={dateError || undefined} aria-describedby={dateMessage !== null || dateError ? "jump-date-message" : undefined}
                onChange={(event) => { setDateWords(event.target.value); setDateError(false); }} className={buttons} />
            </label>
            {(dateMessage !== null || dateError) && <p id="jump-date-message" role={dateError ? "alert" : "status"} className="text-sm text-text-2">{dateMessage ?? "I couldn’t find a past date in those words. Try “yesterday” or use the calendar."}</p>}
            <button type="submit" disabled={Boolean(findingDate)} className={buttons}>Go to date</button>
          </form>
          <label className="grid gap-1">
            Date
            <input
              type="date"
              className={buttons}
              value={day}
              max={today}
              onChange={(e) => {
                changeDay(e.target.value);
                setJumpOpen(false);
              }}
            />
          </label>
          {jumps.map((j) => (
            <button
              type="button"
              className={buttons}
              key={j.label}
              onClick={() => {
                changeDay(j.day, j);
                setJumpOpen(false);
              }}
            >
              {j.label}
            </button>
          ))}
          {layer === "places" && places.length > 0 && (
            <label className="grid gap-1">
              Place
              <select
                className={buttons}
                value={selected ?? ""}
                onChange={(e) => {
                  setSelected(e.target.value || null);
                  setJumpOpen(false);
                }}
              >
                <option value="">Choose a place</option>
                {places.map((p) => (
                  <option value={p.name} key={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </Sheet>
      {cinema && (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[6vh] bg-black" />
          <div className="absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 bg-black px-4 py-3 text-white">
            {still ? (
              <button type="button" className={buttons} onClick={() => seek(seconds + 300)}>
                +5 min
              </button>
            ) : (
              <button
                type="button"
                className={buttons}
                onClick={() => {
                  setNow(false);
                  if (past) setSeconds(0);
                  setPlaying((v) => !v);
                }}
              >
                {realPlayback ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                {realPlayback ? "Pause" : "Play"}
              </button>
            )}
            <select aria-label="Replay speed" className={buttons} value={rate} onChange={(e) => setRate(Number(e.target.value))}>
              {[60, 240, 960].map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
            <input
              type="range"
              aria-label="Time of day"
              aria-valuetext={clock(seconds)}
              className="min-w-40 flex-1 accent-champagne"
              min={0}
              max={timeline?.length ?? 86400}
              step={1}
              value={Math.round(seconds)}
              onChange={(e) => seek(Number(e.target.value))}
            />
            <span className="tabular-nums">{clock(seconds)}</span>
            <span className="rounded-full border border-white/20 px-3 py-1 text-sm">{unit(totals.km, 1)} km</span>
            <span className="rounded-full border border-white/20 px-3 py-1 text-sm">{unit(totals.kwh, 1)} kWh</span>
            <span className="rounded-full border border-white/20 px-3 py-1 text-sm">${unit(totals.uber, 0)} earned</span>
            <button type="button" className={buttons} onClick={leaveCinema} aria-label="Leave cinema mode">
              <X className="size-4" aria-hidden />
              Esc
            </button>
          </div>
        </>
      )}
      {recapCard && timeline && !now && (
        <div role="status" className={`absolute left-1/2 z-20 w-[min(22rem,calc(100%-2rem))] -translate-x-1/2 rounded-2xl border bg-surface-1/95 p-4 text-center shadow-xl backdrop-blur ${cinema ? "bottom-24" : "top-16"}`}>
          <p className="t-headline">{day}</p>
          <p className="t-subhead text-text-2">
            {unit(timeline.totals.km, 1)} km · {unit(timeline.totals.kwh, 1)} kWh · ${unit(timeline.totals.uber, 0)} Uber
          </p>
          <button type="button" className={`${buttons} mt-2`} onClick={() => setRecapCard(false)}>
            Close
          </button>
        </div>
      )}
    </section>
    </WorkspacePanel>
  );
}
