"use client";

import { useState } from "react";

import Link from "next/link";

import { levelTone } from "@/components/kit/gauges";
import { useLive } from "@/components/live/live-provider";
import { cn } from "@/lib/cn";
import { num, plugStatus } from "@/lib/car";

import { BAR_TO_PSI, type Tire, TireSheet } from "@/app/(app)/_components/tire-sheet";

import { GROUND, PACK, PARTS, type PartKey, VIEW } from "./xray-parts";

const TONE_VAR: Record<string, string> = { accent: "var(--accent)", good: "var(--good)", warn: "var(--warn)", bad: "var(--bad)", info: "var(--info)", muted: "var(--text-3)", family: "var(--family)" };

type Fallback = { battery: number | null; range: number | null };

/**
 * D1: the Car page's picture. A side view in x-ray, hand drawn as inline SVG so it stays crisp and follows the theme.
 * The battery pack is a row of cells that fill to the charge, with a tick at the charge limit. Real buttons sit on the
 * parts: pack, charge port, front tires, cabin, rear motor and the software badge.
 */
export function XrayCar({
  fallback,
  tireLowBar = 2.6,
  carName = "Model 3",
  health = null,
  climateKw = 3,
  preview,
}: {
  fallback: Fallback;
  tireLowBar?: number;
  carName?: string;
  /** Battery health in percent for the month the scrubber shows. Cells past it are drawn as lost capacity. */
  health?: number | null;
  /** The estimate from Settings (Power used while warming); the car does not report climate power. */
  climateKw?: number;
  /** ?preview=charging, driving, regen or climate feeds made-up values so every flow can be looked at. */
  preview?: string;
}) {
  const { snap } = useLive();
  const fakes: Record<string, Record<string, string>> = {
    charging: { state: "charging", charger_power: "11", plugged_in: "true", charger_voltage: "240", charge_limit_soc: "80" },
    driving: { state: "driving", power: "22" },
    regen: { state: "driving", power: "-35" },
    climate: { state: "online", is_climate_on: "true" },
  };
  const fake = (preview && fakes[preview]) || {};
  const v = (k: string) => fake[k] ?? snap?.values[k]?.value;
  const [tiresOpen, setTiresOpen] = useState(false);

  const battery = num(v("battery_level")) ?? fallback.battery;
  const pct = Math.max(0, Math.min(100, battery ?? 0));
  const limit = num(v("charge_limit_soc"));
  const state = v("state");
  const charging = state === "charging";
  const asleep = state === "asleep" || state === "offline" || state === "suspended";
  const plug = plugStatus(v("plugged_in"), v("charger_voltage"), v("charger_power"));
  const kw = num(v("charger_power"));
  const inside = num(v("inside_temp"));
  const version = v("version");

  const tires: Tire[] = (
    [
      ["fl", "Front left"],
      ["fr", "Front right"],
      ["rl", "Rear left"],
      ["rr", "Rear right"],
    ] as const
  )
    .map(([key, name]) => ({ key, name, bar: num(v(`tpms_pressure_${key}`)) ?? NaN, warn: v(`tpms_soft_warning_${key}`) === "true" }))
    .filter((t) => Number.isFinite(t.bar) && t.bar > 0);

  const tone = TONE_VAR[levelTone(pct, charging)];
  // Health shrinks the usable part of the pack; the charge fills that part.
  const usable = health == null ? PACK.cells : Math.max(0, Math.min(1, health / 100)) * PACK.cells;
  const filled = (pct / 100) * usable;
  const cellW = PACK.w / PACK.cells;

  // The same conditions as the Energy flow card on Home: power is shown only while it really flows on that line.
  const chargeKw = charging ? Math.max(0, kw ?? 0) : 0;
  const driving = state === "driving";
  const wheelKw = driving ? (num(v("power")) ?? 0) : 0;
  const climate = v("is_climate_on") === "true";
  const flows = [
    { id: "charge", on: chargeKw > 0.1, d: "M862 254 Q862 300 690 284", color: "var(--good)", back: false, text: `${chargeKw.toFixed(1)} kW`, tx: 800, ty: 316, note: `Wall to battery, ${chargeKw.toFixed(1)} kilowatts` },
    { id: "drive", on: driving && Math.abs(wheelKw) > 0.1, d: "M600 282 L706 296", color: "var(--accent)", back: wheelKw < 0, text: `${wheelKw < 0 ? "−" : ""}${Math.abs(wheelKw).toFixed(0)} kW`, tx: 650, ty: 262, note: wheelKw < 0 ? "Wheels back to battery, regeneration" : `Battery to wheels, ${Math.abs(wheelKw).toFixed(0)} kilowatts` },
    { id: "climate", on: climate, d: "M470 266 L440 166", color: "var(--info)", back: false, text: `about ${climateKw.toFixed(0)} kW`, tx: 395, ty: 222, note: "Battery to cabin, estimated" },
  ];
  const flowing = flows.filter((f) => f.on);

  const label: Record<PartKey, { text: string; spoken: string }> = {
    pack: { text: `Pack ${battery == null ? "–" : Math.round(pct)}%${limit ? ` · limit ${limit}%` : ""}`, spoken: `Battery pack, ${battery == null ? "no reading" : `${Math.round(pct)} percent`}, opens Battery health` },
    port: {
      text: charging ? `Charging${kw ? ` ${kw} kW` : ""}` : plug === "not plugged in" ? "Unplugged" : "Plugged in",
      spoken: `Charge port, ${charging ? "charging" : plug === "not plugged in" ? "unplugged" : "plugged in"}, opens Charging`,
    },
    tires: { text: tires.length ? `Tires ${tires.map((t) => Math.round(t.bar * BAR_TO_PSI)).join(" · ")}` : "Tires", spoken: "Tires, opens the four pressures" },
    cabin: { text: `Cabin ${inside == null ? "–" : `${Math.round(inside)}°`.replace("-", "−")}`, spoken: "Cabin temperature, opens Winter" },
    motor: { text: "Motor", spoken: "Rear motor, opens Pace" },
    software: { text: version ? `Software ${String(version).split(" ")[0]}` : "Software", spoken: "Software version, opens Software updates" },
  };

  const hot = PARTS.filter((p) => p.key !== "tires" || tires.length > 0);

  return (
    <div className="relative w-full overflow-hidden rounded-[28px] border bg-surface-1" style={{ aspectRatio: `${VIEW.w} / ${VIEW.h}`, viewTransitionName: "car" }}>
      <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className="absolute inset-0 size-full" role="img" aria-label={`${carName} in x-ray, battery ${battery == null ? "unknown" : `${Math.round(pct)} percent`}. ${flowing.length ? flowing.map((f) => f.note).join(". ") : "No power is flowing right now"}`}>
        <defs>
          <pattern id="xr-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="var(--separator)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={VIEW.w} height={VIEW.h} fill="url(#xr-grid)" />
        <g style={{ opacity: asleep ? 0.6 : 1, transition: "opacity 600ms var(--ease-out)" }}>
          <line x1="60" x2="940" y1={GROUND} y2={GROUND} stroke="var(--separator-strong)" strokeWidth="1.5" />
          {/* Body: outline in thin strokes, open at the wheels. */}
          <g fill="none" stroke="var(--text)" strokeOpacity="0.65" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M212 305 H130 V262 Q130 246 152 242 L262 222 Q312 150 424 132 Q560 118 652 142 Q744 168 790 222 L862 240 Q888 248 888 270 V305 H788 M328 305 H672" />
            <circle cx="270" cy="300" r="58" />
            <circle cx="270" cy="300" r="30" strokeOpacity="0.4" />
            <circle cx="730" cy="300" r="58" />
            <circle cx="730" cy="300" r="30" strokeOpacity="0.4" />
          </g>
          {/* Glass: a faint fill and a pillar. */}
          <path d="M296 224 Q330 170 430 152 L522 148 V224 Z M536 148 L640 152 Q730 178 772 224 H536 Z" fill="var(--info)" fillOpacity="0.1" stroke="var(--text)" strokeOpacity="0.4" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Coolant line under the pack, and the rear motor. */}
          <path d="M312 298 L296 314 H706 L716 300" fill="none" stroke="var(--info)" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="6 6" />
          <rect x="705" y="284" width="50" height="34" rx="9" fill="var(--surface-2)" stroke="var(--text)" strokeOpacity="0.55" strokeWidth="2" />
          <circle cx="730" cy="301" r="6" fill="none" stroke="var(--text)" strokeOpacity="0.55" strokeWidth="2" />
          {/* The pack: cells fill to the charge. */}
          <g>
            {Array.from({ length: PACK.cells }, (_, i) => {
              const f = Math.max(0, Math.min(1, filled - i));
              const lost = i + 1 > usable + 0.001 && usable - i <= 0;
              return (
                <g key={i}>
                  <rect x={PACK.x + i * cellW + 1} y={PACK.y} width={cellW - 2} height={PACK.h} rx="3" fill={lost ? "none" : "var(--surface-3)"} stroke="var(--text)" strokeOpacity={lost ? 0.25 : 0.3} strokeWidth="1" strokeDasharray={lost ? "3 3" : undefined} />
                  {f > 0 && <rect x={PACK.x + i * cellW + 1} y={PACK.y} width={cellW - 2} height={PACK.h} rx="3" fill={tone} fillOpacity={0.25 + 0.65 * f} />}
                </g>
              );
            })}
          </g>
          {limit != null && limit > 0 && limit < 100 && <line x1={PACK.x + (limit / 100) * PACK.w} x2={PACK.x + (limit / 100) * PACK.w} y1={PACK.y - 8} y2={PACK.y + PACK.h + 8} stroke="var(--text)" strokeWidth="2.5" strokeLinecap="round" />}
          {/* Charge port, rear left of the car (right in this view), with a short lead to the pack. */}
          <path d="M862 254 Q862 300 690 284" fill="none" stroke="var(--text)" strokeOpacity="0.3" strokeWidth="2" strokeDasharray="3 5" />
          {flowing.map((f) => (
            <g key={f.id}>
              <path d={f.d} fill="none" stroke={f.color} strokeOpacity="0.9" strokeWidth="4" strokeLinecap="round" strokeDasharray="6 8" className={`flow-dash${f.back ? " flow-back" : ""}`} />
              <text x={f.tx} y={f.ty} fontSize="17" fontWeight="600" fill="var(--text)" textAnchor="middle" className="figure">
                {f.text}
              </text>
            </g>
          ))}
          <circle cx="862" cy="254" r="8" fill="var(--surface-1)" stroke={charging ? "var(--good)" : "var(--text)"} strokeOpacity={charging ? 1 : 0.6} strokeWidth="2.5" />
        </g>
      </svg>

      {hot.map((p) => {
        const common = cn(
          "press group absolute z-[1] flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne",
        );
        const pill = cn(
          "t-caption pointer-events-none absolute whitespace-nowrap rounded-full border bg-surface-1/85 px-2 py-0.5 font-semibold backdrop-blur-sm",
          p.side === "t" && "bottom-full mb-0.5 left-1/2 -translate-x-1/2",
          p.side === "b" && "top-full mt-0.5 left-1/2 -translate-x-1/2",
          p.side === "l" && "right-full mr-0.5 top-1/2 -translate-y-1/2",
          p.side === "r" && "left-full ml-0.5 top-1/2 -translate-y-1/2",
          // On a phone only the pack and the port keep their labels.
          !p.phoneLabel && "max-sm:hidden",
        );
        const inner = (
          <>
            <span className="size-2.5 rounded-full bg-champagne ring-4 ring-champagne/25 transition-transform group-hover:scale-125" />
            <span className={pill}>{label[p.key].text}</span>
          </>
        );
        const style = { left: `${(p.x / VIEW.w) * 100}%`, top: `${(p.y / VIEW.h) * 100}%` };
        return p.href ? (
          <Link key={p.key} href={p.href} aria-label={label[p.key].spoken} className={common} style={style}>
            {inner}
          </Link>
        ) : (
          <button key={p.key} type="button" aria-label={label[p.key].spoken} onClick={() => setTiresOpen(true)} className={common} style={style}>
            {inner}
          </button>
        );
      })}
      <TireSheet open={tiresOpen} onOpenChange={setTiresOpen} tires={tires} lowBar={tireLowBar} />
    </div>
  );
}
