"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { useLive } from "@/components/live/live-provider";
import { useCar } from "@/components/views/use-car";
import { num } from "@/lib/car";
import { useDiscreet } from "@/lib/motion-pref";
import type { PitWallData } from "@/server/pit-wall";
import type { CarSnapshot } from "@/server/snapshot";

/**
 * Pit Wall (work order 7, M1), first slice: every live signal as a thin scrolling trace, ten minutes deep, sampled once a second.
 * A signal the car is not reporting is a flat dotted line saying "not reported". Liveness is judged by the car's own state (the
 * feed's timestamps are when this server received a retained message, not when the car reported, and values are only published
 * on change). While the car is asleep or offline nothing is traced: the strip is dotted and shows the last known value, dimmed.
 * Not built yet: the track map of today's trail.
 */
const WINDOW = 600;
const LIVE_STATES = new Set(["driving", "charging", "online"]);
const W = 600;
const H = 56;

type Strip = { id: string; label: string; unit: string; keys: string[]; digits: number; centre?: boolean; colors?: string[] };

const STRIPS: Strip[] = [
  { id: "speed", label: "Speed", unit: "km/h", keys: ["speed"], digits: 0 },
  { id: "power", label: "Power", unit: "kW", keys: ["power"], digits: 0, centre: true },
  { id: "battery", label: "Battery", unit: "%", keys: ["battery_level"], digits: 0 },
  { id: "range", label: "Range", unit: "km", keys: ["rated_battery_range_km"], digits: 0 },
  { id: "inside", label: "Cabin", unit: "°C", keys: ["inside_temp"], digits: 1 },
  { id: "outside", label: "Outside", unit: "°C", keys: ["outside_temp"], digits: 1 },
  { id: "tires", label: "Tires", unit: "bar", keys: ["tpms_pressure_fl", "tpms_pressure_fr", "tpms_pressure_rl", "tpms_pressure_rr"], digits: 2, colors: ["var(--pw-line)", "var(--pw-accent)", "var(--pw-ok)", "var(--pw-warn)"] },
  { id: "charge", label: "Charge power", unit: "kW", keys: ["charger_power"], digits: 1 },
];

type Sample = number | null;
type Buffers = Record<string, Sample[]>;

const ALL_KEYS = [...new Set(STRIPS.flatMap((s) => s.keys))];

const STATE_LABEL: Record<string, string> = { driving: "Driving", charging: "Charging", online: "Parked", asleep: "Asleep", offline: "Offline", suspended: "Asleep", updating: "Updating" };

function path(vals: Sample[], lo: number, hi: number): string {
  const span = hi - lo || 1;
  let d = "";
  let pen = false;
  vals.forEach((v, i) => {
    if (v == null) {
      pen = false;
      return;
    }
    const x = ((WINDOW - vals.length + i) / (WINDOW - 1)) * W;
    const y = H - 4 - ((v - lo) / span) * (H - 8);
    d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    pen = true;
  });
  return d;
}

export function PitWallView({ snapshot, data }: { snapshot: CarSnapshot; data: PitWallData }) {
  const car = useCar(snapshot);
  const { snap, mode } = useLive();
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const awake = car.state != null && LIVE_STATES.has(car.state) && mode !== "offline";
  const awakeRef = useRef(awake);
  awakeRef.current = awake;
  const discreet = useDiscreet();
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const [buf, setBuf] = useState<Buffers>(() => Object.fromEntries(ALL_KEYS.map((k) => [k, []])));

  useEffect(() => {
    const tick = () => {
      if (document.hidden) return;
      const t = Date.now();
      const values = snapRef.current?.values ?? {};
      setBuf((prev) => {
        const next: Buffers = {};
        for (const k of ALL_KEYS) {
          const v = values[k];
          const fresh = v && awakeRef.current ? num(v.value) : null;
          next[k] = [...prev[k], fresh].slice(-WINDOW);
        }
        return next;
      });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const rp = data.replay;
  const replaying = replayAt != null && rp != null && !awake;
  useEffect(() => {
    if (replayAt == null || !rp) return;
    if (awake) {
      setReplayAt(null);
      return;
    }
    if (replayAt >= rp.t.length) return;
    const id = window.setTimeout(() => setReplayAt((i) => (i == null ? i : i + 1)), 100);
    return () => window.clearTimeout(id);
  }, [replayAt, rp, awake]);
  const shown = awake || replaying;
  const view: Buffers = useMemo(() => {
    if (!replaying || !rp || replayAt == null) return buf;
    const n = Math.min(replayAt, rp.t.length);
    const out: Buffers = Object.fromEntries(ALL_KEYS.map((k) => [k, []]));
    out.speed = rp.speed.slice(0, n);
    out.power = rp.power.slice(0, n);
    out.battery_level = rp.battery.slice(0, n);
    return out;
  }, [replaying, rp, replayAt, buf]);
  const lastKnown = (keys: string[]) => keys.map((k) => num(snap?.values[k]?.value));

  const stateKey = car.state ?? (snap ? "offline" : null);
  const stateText = stateKey ? (STATE_LABEL[stateKey] ?? stateKey) : mode === "connecting" ? "Connecting" : "Not reported";

  return (
    <section
      aria-label="Pit Wall"
      className="pw min-w-0 max-w-full overflow-hidden rounded-2xl border p-3 sm:p-4"
      style={
        {
          "--pw-bg": "#07080a",
          "--pw-line": "#c9ccd1",
          "--pw-grid": "#1c1f24",
          "--pw-dim": "#6b7078",
          "--pw-accent": "#d9bf8c",
          "--pw-ok": "#45c27a",
          "--pw-warn": "#e0a43a",
          background: "var(--pw-bg)",
          color: "var(--pw-line)",
          borderColor: "var(--pw-grid)",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        } as React.CSSProperties
      }
    >
      <header className="mb-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
        <span className="text-base font-semibold tracking-wide" style={{ color: "var(--pw-accent)" }}>
          {stateText.toUpperCase()}
        </span>
        <span style={{ color: "var(--pw-dim)" }}>
          {awake ? "live feed" : snap ? "car not awake: nothing is traced live" : "feed not reporting"}
        </span>
        <span style={{ color: "var(--pw-dim)" }}>
          today {snapshot.today ? `${Math.round(snapshot.today.km)} km${snapshot.today.kwh != null ? ` · ${snapshot.today.kwh.toFixed(1)} kWh` : ""}` : "not reported"}
        </span>
        <span style={{ color: "var(--pw-dim)" }}>
          on the road {data.todayMinutes} min
          {data.todayWhKm != null && ` · ${Math.round(data.todayWhKm)} Wh/km${data.usualWhKm != null ? ` against ${Math.round(data.usualWhKm)} usual for this temperature` : " (no usual for this temperature yet)"}`}
        </span>
        <span className="ml-auto text-xs" style={{ color: "var(--pw-dim)" }}>
          {replaying ? "whole drive" : "last 10 min"}
        </span>
      </header>
      {!awake && rp && (
        <div className="mb-3 flex flex-wrap items-center gap-3 text-xs">
          {replaying ? (
            <>
              <span className="font-semibold tracking-wide" style={{ color: "var(--pw-warn)" }}>
                REPLAY · {rp.date}
              </span>
              <button type="button" onClick={() => setReplayAt(null)} className="rounded border px-2 py-1" style={{ borderColor: "var(--pw-grid)", color: "var(--pw-line)" }}>
                Stop replay
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setReplayAt(1)} className="rounded border px-2 py-1" style={{ borderColor: "var(--pw-accent)", color: "var(--pw-accent)" }}>
              Replay last drive ({rp.date}, {Math.round(rp.km)} km)
            </button>
          )}
          <span style={{ color: "var(--pw-dim)" }}>Speed, power and battery come from the recorded drive; the rest were not recorded in it.</span>
        </div>
      )}
      <ul className="grid grid-cols-1 gap-px sm:grid-cols-2" style={{ background: "var(--pw-grid)" }}>
        {STRIPS.map((s) => (
          <StripRow key={s.id} s={s} buf={view} awake={shown} replay={replaying} known={lastKnown(s.keys)} />
        ))}
      </ul>
      {!discreet && data.trail && (
        <TrackMap trail={data.trail} live={awake && car.lat != null && car.lon != null ? { lat: car.lat as number, lon: car.lon as number } : null} replayAt={replaying ? replayAt : null} replay={rp} />
      )}
      {!discreet && data.sectors.length > 0 && (
        <div className="mt-3">
          <h2 className="mb-1 text-xs" style={{ color: "var(--pw-dim)" }}>
            SECTORS · your repeated routes, latest run against your own best and average
          </h2>
          <ul className="grid gap-px text-sm" style={{ background: "var(--pw-grid)" }}>
            {data.sectors.map((s) => {
              const diff = Math.round(s.lastMin - s.bestMin);
              return (
                <li key={`${s.from}>${s.to}`} className="flex flex-wrap items-baseline justify-between gap-x-3 p-2" style={{ background: "var(--pw-bg)" }}>
                  <span className="min-w-0 truncate">
                    {s.from} → {s.to}
                  </span>
                  <span className="tabular-nums" style={{ color: "var(--pw-dim)" }}>
                    {s.lastDay} · {Math.round(s.lastMin)} min · {diff <= 0 ? "your best" : `${diff} min slower than best`} · avg {Math.round(s.avgMin)} · {s.n} runs
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs" style={{ color: "var(--pw-dim)" }}>
        Values come from the same live feed as the Board, once a second. A trace breaks when the car stops reporting; a value older than 90 seconds is never drawn as live.
      </p>
    </section>
  );
}

function traceBounds(all: number[], centre: boolean | undefined) {
  if (!all.length) return { lo: 0, hi: 1 };
  let a = Math.min(...all);
  let b = Math.max(...all);
  if (centre) {
    const m = Math.max(Math.abs(a), Math.abs(b), 1);
    a = -m;
    b = m;
  } else if (b - a < 1e-6) {
    a -= 1;
    b += 1;
  } else {
    const pad = (b - a) * 0.15;
    a -= pad;
    b += pad;
  }
  return { lo: a, hi: b };
}

function StripRow({ s, buf, awake, replay, known }: { s: Strip; buf: Buffers; awake: boolean; replay: boolean; known: (number | null)[] }) {
  const series = s.keys.map((k) => buf[k] ?? []);
  const all = series.flat().filter((v): v is number => v != null);
  const reported = all.length > 0;
  const lastOf = (vals: Sample[]) => vals[vals.length - 1] ?? null;
  const current = s.keys.length === 1 ? (awake ? lastOf(series[0]) : known[0]) : null;
  const dim = !awake;
  const { lo, hi } = traceBounds(all, s.centre);
  const zero = s.centre ? H - 4 - ((0 - lo) / (hi - lo || 1)) * (H - 8) : null;
  const hasKnown = known.some((v) => v != null);
  const fmt = (v: number) => v.toFixed(s.digits);

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 p-2" style={{ background: "var(--pw-bg)" }}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs" style={{ color: "var(--pw-dim)" }}>
          <span>{s.label.toUpperCase()}</span>
          {!awake && hasKnown && <span>last known · car not awake</span>}
          {replay && !reported && <span>not recorded in the drive log</span>}
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${s.label}: ${reported ? "last ten minutes" : "not reported"}`} className="h-14 w-full">
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--pw-grid)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {zero != null && reported && awake && <line x1="0" x2={W} y1={zero} y2={zero} stroke="var(--pw-dim)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
          {reported && awake ? (
            series.map((vals, i) => (
              <path key={s.keys[i]} d={path(vals, lo, hi)} fill="none" stroke={s.colors?.[i] ?? (s.centre ? "var(--pw-accent)" : "var(--pw-line)")} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            ))
          ) : (
            <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="var(--pw-dim)" strokeWidth="1.5" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
          )}
          {reported && awake && <line x1={W - 1} x2={W - 1} y1="0" y2={H} stroke="var(--pw-accent)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
      <div className="text-right tabular-nums" style={{ minWidth: "5.5rem" }}>
        {s.keys.length === 1 ? (
          current != null && (awake ? reported : hasKnown) ? (
            <>
              <span className="text-2xl" style={{ color: dim ? "var(--pw-dim)" : s.centre && current < 0 ? "var(--pw-ok)" : "var(--pw-line)" }}>
                {fmt(current)}
              </span>
              <span className="ml-1 text-xs" style={{ color: "var(--pw-dim)" }}>
                {s.unit}
              </span>
            </>
          ) : (
            <span className="text-xs" style={{ color: "var(--pw-dim)" }}>
              {reported ? "no recent value" : "not reported"}
            </span>
          )
        ) : (awake ? reported : hasKnown) ? (
          <div className="text-xs leading-tight">
            {s.keys.map((k, i) => {
              const v = awake ? lastOf(buf[k] ?? []) : known[i];
              return (
                <div key={k} style={{ color: dim ? "var(--pw-dim)" : s.colors?.[i] }}>
                  {["FL", "FR", "RL", "RR"][i]} {v != null ? v.toFixed(s.digits) : "—"}
                </div>
              );
            })}
          </div>
        ) : (
          <span className="text-xs" style={{ color: "var(--pw-dim)" }}>
            not reported
          </span>
        )}
      </div>
    </li>
  );
}

/**
 * Track map: the trail as a thin line drawn only from the saved positions (no map tiles, no street names), scaled to fit, with the
 * car's position: live while the car is awake, the replay marker during a replay, else the end of the trail.
 */
function TrackMap({ trail, live, replayAt, replay }: { trail: NonNullable<PitWallData["trail"]>; live: { lat: number; lon: number } | null; replayAt: number | null; replay: PitWallData["replay"] }) {
  const W2 = 320;
  const H2 = 180;
  const pad = 14;
  const lats = trail.lat;
  const lons = trail.lon;
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180); // east-west metres shrink with latitude
  const w = Math.max((maxLon - minLon) * k, 1e-6);
  const h = Math.max(maxLat - minLat, 1e-6);
  const scale = Math.min((W2 - 2 * pad) / w, (H2 - 2 * pad) / h);
  const ox = (W2 - w * scale) / 2;
  const oy = (H2 - h * scale) / 2;
  const pt = (la: number, lo: number) => [ox + (lo - minLon) * k * scale, H2 - oy - (la - minLat) * scale] as const;
  const d = lats.map((la, i) => { const [x, y] = pt(la, lons[i]); return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }).join("");
  let marker: readonly [number, number] | null = null;
  let kind = "end of the trail";
  const sameDrive = replay != null && replay.lat.length === lats.length && replay.date === trail.date;
  if (replayAt != null && replay && replay.lat.length) {
    const i = Math.min(replayAt, replay.lat.length) - 1;
    if (i >= 0) { marker = pt(replay.lat[i], replay.lon[i]); kind = "replay position"; }
  } else if (live) {
    marker = pt(Math.min(Math.max(live.lat, minLat - 0.02), maxLat + 0.02), Math.min(Math.max(live.lon, minLon - 0.02), maxLon + 0.02));
    kind = "car now";
  } else if (lats.length) {
    marker = pt(lats[lats.length - 1], lons[lons.length - 1]);
  }
  void sameDrive;
  return (
    <div className="mt-3">
      <h2 className="mb-1 text-xs" style={{ color: "var(--pw-dim)" }}>
        TRACK · {trail.today ? "today's latest drive" : `latest drive, ${trail.date} (nothing driven today)`}
      </h2>
      <svg viewBox={`0 0 ${W2} ${H2}`} role="img" aria-label={`Track map of the ${trail.today ? "latest drive today" : "latest drive"}; marker shows the ${kind}`} className="h-44 w-full" style={{ background: "var(--pw-bg)", border: "1px solid var(--pw-grid)" }}>
        <path d={d} fill="none" stroke="var(--pw-line)" strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {marker && <circle cx={marker[0]} cy={marker[1]} r="4" fill="var(--pw-accent)" />}
      </svg>
      <p className="mt-1 text-xs" style={{ color: "var(--pw-dim)" }}>
        Marker: {kind}. Drawn from saved positions only, with no map underneath.
      </p>
    </div>
  );
}
