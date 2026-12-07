"use client";

import { useEffect, useId, useState } from "react";

import { useCar } from "@/components/views/use-car";
import { useDiscreet } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";
import type { ThermalHistory, ThermalPoint } from "@/server/thermal";

/**
 * Thermal view (work order 7, N1): the assembled car drawn through a heat palette, coloured only by temperatures the car itself
 * reports. A phone camera cannot see heat, so nothing here is measured by a camera or guessed from brightness. Zones the car does
 * not report are hatched grey and say "not reported". Not built yet: the cold-night time-lapse, the comparison chips and the Lens.
 */
const BAR_TO_PSI = 14.5038;

type Stop = [number, [number, number, number]];
const STOPS: Stop[] = [
  [-30, [75, 29, 143]], // deep violet
  [-15, [42, 82, 217]], // blue
  [0, [25, 179, 166]], // teal
  [15, [242, 213, 49]], // yellow
  [30, [255, 248, 225]], // white-hot
];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export function heat(t: number): string {
  const x = clamp(t, STOPS[0][0], STOPS[STOPS.length - 1][0]);
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i];
    if (x <= t1) {
      const [t0, c0] = STOPS[i - 1];
      const f = (x - t0) / (t1 - t0);
      return `rgb(${c0.map((v, k) => Math.round(v + (c1[k] - v) * f)).join(",")})`;
    }
  }
  return "rgb(255,248,225)";
}

type ZoneId = "cabin" | "air" | "battery" | "motor" | "glass" | "tire-fl" | "tire-rl";
type Zone = { id: ZoneId; label: string; d?: string; ellipse?: { cx: number; cy: number; rx: number; ry: number; rot: number } };

// Hand-traced over the 1344 x 752 N1 picture. Only the near side of the car is visible: front left and rear left tires.
const ZONES: Zone[] = [
  { id: "cabin", label: "Cabin", d: "M600 270 L760 150 L900 118 L1010 108 L1110 120 L1160 168 L1148 215 L1020 255 L850 275 L790 292 L700 285 Z" },
  { id: "glass", label: "Windshield glass", d: "M385 262 L545 160 L640 125 L770 150 L742 255 L600 272 Z" },
  { id: "battery", label: "Battery under the floor", d: "M775 538 L1138 480 L1165 494 L788 558 Z" },
  { id: "motor", label: "Motor", d: "M1060 505 L1168 482 L1180 520 L1075 545 Z" },
  { id: "tire-fl", label: "Front left tire", ellipse: { cx: 683, cy: 530, rx: 82, ry: 122, rot: 8 } },
  { id: "tire-rl", label: "Rear left tire", ellipse: { cx: 1224, cy: 416, rx: 54, ry: 92, rot: 6 } },
];

export function ThermalView({ snapshot, history }: { snapshot: CarSnapshot; history: ThermalHistory | null }) {
  const car = useCar(snapshot);
  const discreet = useDiscreet();
  const uid = useId().replace(/:/g, "");
  const inside = car.inside;
  const outside = car.outside;
  const psi = (b: number | null) => (b == null ? null : Math.round(b * BAR_TO_PSI));
  const tires = { fl: psi(car.tires.fl), fr: psi(car.tires.fr), rl: psi(car.tires.rl), rr: psi(car.tires.rr) };
  // The feed keeps the last message after the car sleeps, so "live" is judged by the car being awake, not by a value existing.
  const awake = car.state === "driving" || car.state === "charging" || car.state === "online";
  const src = awake ? "live" : `last known${car.savedAt ? `, saved ${car.savedAt}` : ""}`;

  // Which zones have a real value, and which reading it comes from.
  const real: Record<string, { text: string; temp: number | null; key: string }> = {
    cabin: { text: inside == null ? "not reported" : `${inside.toFixed(1)} °C`, temp: inside, key: "inside_temp" },
    air: { text: outside == null ? "not reported" : `${outside.toFixed(1)} °C`, temp: outside, key: "outside_temp" },
  };
  const unreported: ZoneId[] = ["battery", "motor", "glass"];

  const rows: { name: string; value: string; key: string; hatched: boolean }[] = [
    { name: "Cabin", value: real.cabin.text, key: "inside_temp", hatched: inside == null },
    { name: "Air around the car", value: real.air.text, key: "outside_temp", hatched: outside == null },
    { name: "Battery under the floor", value: "not reported", key: "no temperature or heater key from this car", hatched: true },
    { name: "Motor", value: "not reported", key: "no temperature key from this car", hatched: true },
    { name: "Windshield glass", value: "not reported", key: "no temperature key from this car", hatched: true },
    { name: "Tire temperature (all four)", value: "not reported", key: "the car reports pressure only", hatched: true },
    { name: "Tire pressure FL / FR / RL / RR", value: [tires.fl, tires.fr, tires.rl, tires.rr].map((p) => (p == null ? "–" : `${p}`)).join(" / ") + " psi", key: "tpms_pressure_*", hatched: false },
  ];

  const sentence =
    inside != null && outside != null
      ? `Cabin ${inside.toFixed(0)} °C, outside ${outside.toFixed(0)} °C (${src}). ${car.climateOn ? "The climate is running." : "The climate is off."} Battery, motor and glass temperatures are not reported by this car.`
      : "This car has no recent cabin or outside reading to colour from.";

  return (
    <section aria-label="Thermal" className="grid gap-3 rounded-2xl border p-3 sm:p-4" style={{ background: "#07080a", color: "#d6d8dc", borderColor: "#1c1f24" }}>
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-base font-semibold" style={{ color: "#d9bf8c" }}>
          Thermal
        </h2>
        <span className="text-xs" style={{ color: "#8b9099" }}>
          Colours show the car's own sensors, not a camera.
        </span>
      </header>

      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="relative overflow-hidden rounded-xl" style={{ aspectRatio: "1344 / 752" }}>
          {/* biome-ignore lint/performance/noImgElement: a local picture under a traced overlay */}
          <img src="/scenes/demo-1536.webp" srcSet="/scenes/demo-960.webp 960w, /scenes/demo-1536.webp 1536w" sizes="(min-width: 768px) 70vw, 100vw" alt="Illustration of the fictional blue electric car" className="absolute inset-0 size-full object-cover" style={{ filter: "grayscale(1) contrast(1.05) brightness(0.8)" }} />
          <svg viewBox="0 0 1344 752" className="absolute inset-0 size-full" role="img" aria-label="Heat zones; readings are listed beside the illustration">
            <defs>
              <pattern id={`${uid}-hatch`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="10" height="10" fill="#4a4d54" fillOpacity="0.55" />
                <line x1="0" y1="0" x2="0" y2="10" stroke="#9aa0aa" strokeWidth="2.5" />
              </pattern>
              <radialGradient id={`${uid}-air`} cx="50%" cy="52%" r="62%">
                <stop offset="0.45" stopColor={outside != null ? heat(outside) : "#4a4d54"} stopOpacity="0" />
                <stop offset="1" stopColor={outside != null ? heat(outside) : "#4a4d54"} stopOpacity={outside != null ? 0.5 : 0.22} />
              </radialGradient>
              <filter id={`${uid}-soft`} x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation="6" />
              </filter>
            </defs>
            <rect width="1344" height="752" fill={`url(#${uid}-air)`} style={{ mixBlendMode: "screen" }} />
            {ZONES.map((z) => {
              const isReal = z.id === "cabin";
              const fill = isReal && inside != null ? heat(inside) : `url(#${uid}-hatch)`;
              const common = { fill, fillOpacity: isReal && inside != null ? 0.62 : 1, stroke: "#c9ccd1", strokeOpacity: 0.55, strokeWidth: 1.5, strokeDasharray: isReal && inside != null ? undefined : "5 4", vectorEffect: "non-scaling-stroke" as const };
              const tireText = z.id === "tire-fl" ? tires.fl : z.id === "tire-rl" ? tires.rl : null;
              return z.d ? (
                <path key={z.id} d={z.d} {...common} filter={isReal && inside != null ? `url(#${uid}-soft)` : undefined} aria-label={`${z.label}: ${unreported.includes(z.id) ? "not reported" : real[z.id]?.text}`} />
              ) : (
                <g key={z.id}>
                  <ellipse cx={z.ellipse?.cx} cy={z.ellipse?.cy} rx={z.ellipse?.rx} ry={z.ellipse?.ry} transform={`rotate(${z.ellipse?.rot} ${z.ellipse?.cx} ${z.ellipse?.cy})`} {...common} aria-label={`${z.label}: temperature not reported${tireText != null ? `, pressure ${tireText} psi` : ""}`} />
                  {tireText != null && (
                    <text x={z.ellipse?.cx} y={(z.ellipse?.cy ?? 0) + 6} textAnchor="middle" fontSize="30" fontWeight="700" fill="#fff" stroke="#000" strokeWidth="4" paintOrder="stroke" style={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>
                      {tireText}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <p className="absolute bottom-2 left-3 rounded px-2 py-1 text-xs" style={{ background: "rgba(7,8,10,0.7)", color: "#c9ccd1" }}>
            Hatched grey: the car does not report it.
          </p>
        </div>

        <Scale inside={inside} outside={outside} />
      </div>

      <p className="text-sm" style={{ color: "#d6d8dc" }}>
        {sentence}
      </p>

      {history && <Compare history={history} />}
      {history && <NightLapse history={history} />}

      <ul className="grid gap-px text-sm sm:grid-cols-2" style={{ background: "#1c1f24" }}>
        {rows.map((r) => (
          <li key={r.name} className="flex flex-wrap items-baseline justify-between gap-x-3 p-2" style={{ background: "#07080a" }}>
            <span>{r.name}</span>
            <span className="tabular-nums" style={{ color: r.hatched ? "#8b9099" : "#d6d8dc" }}>
              {r.value}
            </span>
            <span className="basis-full text-xs" style={{ color: "#6b7078" }}>
              from {r.key}
            </span>
          </li>
        ))}
      </ul>

      <details className="text-xs" style={{ color: "#8b9099" }}>
        <summary className="flex min-h-11 cursor-pointer items-center">About this view</summary>
        <p className="mt-1">
          A phone camera cannot see heat; only a thermal camera can. This view colours the car from the temperatures the car itself reports (cabin and outside air today) and shows tire pressure, which is real and moves with the cold. Anything the car does not report is hatched, never coloured. The far-side tires are not visible in this picture: front right {tires.fr ?? "–"} psi, rear right {tires.rr ?? "–"} psi.
        </p>
        {!discreet && <p className="mt-1">Not built yet: the phone Lens.</p>}
      </details>
    </section>
  );
}

function Scale({ inside, outside }: { inside: number | null; outside: number | null }) {
  const lo = -30;
  const hi = 30;
  const H = 260;
  const y = (t: number) => H - ((clamp(t, lo, hi) - lo) / (hi - lo)) * H;
  // Top of the bar is the hottest, so the stops must run from 0% (30 °C) down to 100% (-30 °C), in ascending percentage order.
  const grad = [...STOPS].reverse().map(([t, c]) => `rgb(${c.join(",")}) ${(100 - ((t - lo) / (hi - lo)) * 100).toFixed(0)}%`).join(", ");
  return (
    <section className="flex items-stretch gap-2 md:flex-col md:items-start" aria-label="Temperature scale">
      <svg viewBox={`0 0 130 ${H + 20}`} className="h-64 w-32" role="img" aria-label={`Temperature scale from ${lo} to ${hi} degrees. Cabin ${inside == null ? "not reported" : `${inside.toFixed(1)}`}, outside ${outside == null ? "not reported" : `${outside.toFixed(1)}`}`}>
        <foreignObject x="0" y="10" width="26" height={H}>
          <div style={{ width: 26, height: H, background: `linear-gradient(to bottom, ${grad})`, borderRadius: 4 }} />
        </foreignObject>
        {[-30, -15, 0, 15, 30].map((t) => (
          <text key={t} x="32" y={y(t) + 14} fontSize="11" fill="#8b9099">
            {t} °C
          </text>
        ))}
        {inside != null && (
          <g>
            <line x1="0" x2="92" y1={y(inside) + 10} y2={y(inside) + 10} stroke="#fff" strokeWidth="1.5" />
            <text x="94" y={y(inside) + 14} fontSize="12" fill="#fff">
              cabin
            </text>
          </g>
        )}
        {outside != null && (
          <g>
            <line x1="0" x2="92" y1={y(outside) + 10} y2={y(outside) + 10} stroke="#d9bf8c" strokeWidth="1.5" strokeDasharray="4 3" />
            <text x="94" y={y(outside) + 24} fontSize="12" fill="#d9bf8c">
              air
            </text>
          </g>
        )}
      </svg>
    </section>
  );
}

/** A small car with the cabin and the air coloured from one reading. */
function MiniCar({ inside, outside, alt }: { inside: number | null; outside: number | null; alt: string }) {
  const uid = useId().replace(/:/g, "");
  const cabin = ZONES.find((z) => z.id === "cabin")?.d;
  return (
    <div className="relative overflow-hidden rounded-lg" style={{ aspectRatio: "1344 / 752" }}>
      {/* biome-ignore lint/performance/noImgElement: a small local picture under a traced overlay */}
      <img src="/views/anatomy/n1-720.webp" alt="" className="absolute inset-0 size-full object-cover" style={{ filter: "grayscale(1) contrast(1.05) brightness(0.8)" }} />
      <svg viewBox="0 0 1344 752" className="absolute inset-0 size-full" role="img" aria-label={alt}>
        <defs>
          <radialGradient id={`${uid}-a`} cx="50%" cy="52%" r="62%">
            <stop offset="0.45" stopColor={outside != null ? heat(outside) : "#4a4d54"} stopOpacity="0" />
            <stop offset="1" stopColor={outside != null ? heat(outside) : "#4a4d54"} stopOpacity="0.55" />
          </radialGradient>
        </defs>
        <rect width="1344" height="752" fill={`url(#${uid}-a)`} style={{ mixBlendMode: "screen" }} />
        {cabin && inside != null && <path d={cabin} fill={heat(inside)} fillOpacity="0.7" />}
      </svg>
    </div>
  );
}

function Compare({ history }: { history: ThermalHistory }) {
  const items: { title: string; p: ThermalPoint | null }[] = [
    { title: history.latest?.today ? "This morning (first awake reading today)" : "Latest awake reading", p: history.latest },
    { title: "Coldest on record", p: history.coldest },
    { title: "Mildest on record", p: history.mildest },
  ];
  return (
    <div>
      <h3 className="mb-1 text-xs" style={{ color: "#8b9099" }}>
        COMPARE · only readings taken while the car was awake ({history.awakeCount} so far, over {history.spanDays < 1 ? "less than a day" : `${Math.round(history.spanDays)} days`})
      </h3>
      <ul className="grid gap-2 sm:grid-cols-3">
        {items.map((it) => (
          <li key={it.title} className="rounded-lg border p-2 text-xs" style={{ borderColor: "#1c1f24", background: "#0b0c0f" }}>
            {it.p ? (
              <>
                <MiniCar inside={it.p.inside} outside={it.p.outside} alt={`${it.title}: cabin ${it.p.inside.toFixed(1)} degrees, outside ${it.p.outside.toFixed(1)} degrees`} />
                <div className="mt-1" style={{ color: "#d6d8dc" }}>
                  {it.title}
                </div>
                <div className="tabular-nums" style={{ color: "#8b9099" }}>
                  {it.p.label} · cabin {it.p.inside.toFixed(1)} °C · outside {it.p.outside.toFixed(1)} °C
                </div>
              </>
            ) : (
              <div style={{ color: "#8b9099" }}>{it.title}: no awake reading yet.</div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The cold-night time-lapse needs genuine awake readings across the night. While the car sleeps the journal repeats the last value it
 * heard, so those rows are never used. With too few readings the view says so instead of drawing a curve.
 */
function NightLapse({ history }: { history: ThermalHistory }) {
  const pts = history.night;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (i >= pts.length - 1) {
      setPlaying(false);
      return;
    }
    const id = window.setTimeout(() => setI((n) => n + 1), Math.max(120, 10_000 / Math.max(1, pts.length)));
    return () => window.clearTimeout(id);
  }, [playing, i, pts.length]);

  if (!history.nightEnough) {
    return (
      <p className="rounded-lg border p-2 text-xs" style={{ borderColor: "#1c1f24", color: "#8b9099" }}>
        Cold-night time-lapse is not available: the car was awake for only {pts.length} reading{pts.length === 1 ? "" : "s"} between 18:00 and 09:00 in the last 20 hours (it needs at least 6 over 4 hours or more). While the car sleeps the journal only repeats its last reading, so drawing a cooling curve from those rows would be invented.
      </p>
    );
  }
  const p = pts[Math.min(i, pts.length - 1)];
  return (
    <div className="grid gap-2 rounded-lg border p-2 text-xs" style={{ borderColor: "#1c1f24" }}>
      <MiniCar inside={p.inside} outside={p.outside} alt={`Night time-lapse at ${p.label}: cabin ${p.inside.toFixed(1)} degrees, outside ${p.outside.toFixed(1)} degrees`} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => (i >= pts.length - 1 ? (setI(0), setPlaying(true)) : setPlaying((v) => !v))} className="rounded border px-2 py-1" style={{ borderColor: "#d9bf8c", color: "#d9bf8c" }}>
          {playing ? "Pause" : "Play the night"}
        </button>
        <input
          type="range"
          min={0}
          max={pts.length - 1}
          value={i}
          onChange={(e) => {
            setPlaying(false);
            setI(Number(e.target.value));
          }}
          aria-label="Night time-lapse position"
          className="min-w-40 flex-1"
        />
        <span className="tabular-nums" style={{ color: "#d6d8dc" }}>
          {p.label} · cabin {p.inside.toFixed(1)} °C · outside {p.outside.toFixed(1)} °C{p.preheating ? " · preheating" : ""}
        </span>
      </div>
    </div>
  );
}
