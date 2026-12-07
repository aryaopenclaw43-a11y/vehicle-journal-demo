"use client";

import { Fan, Plug, Zap } from "lucide-react";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";

/**
 * C6: a small live diagram. Wall to battery while charging, battery to wheels while driving, battery to cabin while the
 * climate runs. The dashes move only while power really flows on that line (and stand still with Background motion off).
 */
export function EnergyFlow({ climateKw }: { climateKw: number }) {
  const { snap } = useLive();
  const v = (k: string) => snap?.values[k]?.value;
  const charging = v("state") === "charging";
  const chargeKw = charging ? Math.max(0, num(v("charger_power")) ?? 0) : 0;
  const power = num(v("power")) ?? 0; // kW at the wheels: positive uses the battery, negative is regen
  const driving = v("state") === "driving";
  const wheelKw = driving ? power : 0;
  const climate = v("is_climate_on") === "true";

  const lines = [
    { id: "wall", on: chargeKw > 0.1, kw: chargeKw, label: `${chargeKw.toFixed(1)} kW`, d: "M64 80 H150", note: "Wall to battery" },
    { id: "wheels", on: driving && Math.abs(wheelKw) > 0.1, kw: Math.abs(wheelKw), label: `${wheelKw < 0 ? "−" : ""}${Math.abs(wheelKw).toFixed(0)} kW`, d: "M210 70 H300", note: wheelKw < 0 ? "Wheels back to battery (regeneration)" : "Battery to wheels", back: wheelKw < 0 },
    { id: "cabin", on: climate, kw: climateKw, label: `about ${climateKw.toFixed(0)} kW`, d: "M200 100 L300 128", note: "Battery to cabin (estimated)" },
  ];
  const none = !lines.some((l) => l.on);

  return (
    <Card
      title="Energy flow"
      info={
        <InfoButton title="Energy flow">
          <p>
            Where the power is going right now. The wall line shows the charger power and the wheels line shows the car power, both measured by the car. The car does not report how much the climate system draws, so the cabin line shows the estimate from Settings (Power used while warming).
            Lines move only while power flows.
          </p>
        </InfoButton>
      }
    >
      <svg viewBox="0 0 380 160" className="block h-auto w-full max-w-md" role="img" aria-label={none ? "No power is flowing right now" : lines.filter((l) => l.on).map((l) => `${l.note}, ${l.label}`).join(". ")}>
        {lines.map((l) => (
          <g key={l.id}>
            <path d={l.d} fill="none" stroke="var(--separator-strong)" strokeWidth={3} strokeLinecap="round" />
            {l.on && (
              <path d={l.d} fill="none" stroke={l.id === "wall" ? "var(--good)" : l.id === "cabin" ? "var(--info)" : "var(--accent)"} strokeWidth={3} strokeLinecap="round" strokeDasharray="6 8" className={`flow-dash${l.back ? " flow-back" : ""}`} />
            )}
          </g>
        ))}
        <g fill="var(--surface-2)" stroke="var(--separator-strong)">
          <rect x="6" y="56" width="58" height="48" rx="12" />
          <rect x="150" y="52" width="60" height="62" rx="14" />
          <rect x="300" y="52" width="68" height="36" rx="12" />
          <rect x="300" y="112" width="68" height="36" rx="12" />
        </g>
        <g fontSize="12" fontWeight="500" fill="var(--text-2)" textAnchor="middle">
          <text x="35" y="124">Wall</text>
          <text x="180" y="134">Battery</text>
          <text x="334" y="102" fill="var(--text-3)" fontSize="11">Wheels</text>
          <text x="334" y="162" fill="var(--text-3)" fontSize="11">Cabin</text>
        </g>
        <g fontSize="13" fontWeight="600" fill="var(--text)" textAnchor="middle">
          {lines.filter((l) => l.on).map((l) => (
            <text key={l.id} x={l.id === "wall" ? 107 : l.id === "wheels" ? 255 : 262} y={l.id === "wall" ? 70 : l.id === "wheels" ? 60 : 108} className="figure">
              {l.label}
            </text>
          ))}
        </g>
      </svg>
      <p className="t-footnote mt-1 flex items-center gap-2 text-text-2">
        {none ? (
          "Nothing is flowing right now."
        ) : (
          <>
            {chargeKw > 0.1 && (
              <span className="inline-flex items-center gap-1">
                <Plug className="size-4" aria-hidden /> charging
              </span>
            )}
            {driving && (
              <span className="inline-flex items-center gap-1">
                <Zap className="size-4" aria-hidden /> driving
              </span>
            )}
            {climate && (
              <span className="inline-flex items-center gap-1">
                <Fan className="size-4" aria-hidden /> climate on
              </span>
            )}
          </>
        )}
      </p>
    </Card>
  );
}
