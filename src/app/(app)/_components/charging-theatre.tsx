"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Clapperboard, X } from "lucide-react";

import { Curve } from "@/app/(app)/charging/[id]/_curve";
import { useLive } from "@/components/live/live-provider";
import { XrayCar } from "@/components/xray/xray-car";
import { num } from "@/lib/car";

import { ChargeBy } from "./charge-by";

export type TheatreInfo = { rate: number | null; firstDrive: number | null; climateKw: number; battery: number | null; range: number | null };

/**
 * G6 (21): while a charge runs, the Home stage offers "Watch". It opens full screen with the X-Ray car and its flowing energy,
 * the live charge curve drawing itself, the charge-by clock, and the cost so far at the home price (an estimate).
 * `?preview=charging` feeds made-up numbers so it can be seen without a real charge.
 */
export function ChargingTheatre({ info, preview, charging }: { info: TheatreInfo; preview: boolean; charging: boolean }) {
  const [open, setOpen] = useState(false);
  const { snap } = useLive();
  const v = (k: string) => (preview ? ({ charge_energy_added: "7.4" } as Record<string, string>)[k] : undefined) ?? snap?.values[k]?.value;
  const pts = useRef<{ t: number; kw: number | null; pct: number | null }[]>([]);
  const t0 = useRef(0);
  const [, tick] = useState(0);
  const closeBtn = useRef<HTMLButtonElement>(null);

  const recordSample = useEffectEvent((n: number) => {
    const kw = preview ? 11 - n * 0.02 : num(snap?.values.charger_power?.value);
    const pct = preview ? 52 + n * 0.45 : num(snap?.values.battery_level?.value);
    pts.current.push({ t: (Date.now() - t0.current) / 60_000, kw, pct });
    tick((x) => x + 1);
  });

  useEffect(() => {
    if (!open) return;
    pts.current = [];
    t0.current = Date.now();
    let n = 0;
    const sample = () => recordSample(++n);
    // The curve is made from the live readings: a point now and then every 10 seconds (every second in the preview, so it fills quickly).
    sample();
    const id = window.setInterval(sample, preview ? 1000 : 10_000);
    closeBtn.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("keydown", esc);
    };
  }, [open, preview]);

  if (!charging && !preview) return null;
  const added = num(v("charge_energy_added"));
  const cost = added != null && info.rate != null ? added * info.rate : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="press t-caption material absolute top-3 left-3 z-[2] inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold text-good lg:top-4 lg:left-4"
      >
        <Clapperboard className="size-4" aria-hidden />
        Watch
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Charging theatre" className="cut-in fixed inset-0 z-[70] overflow-y-auto bg-bg/90 p-4 backdrop-blur-xl md:p-8">
          <div className="mx-auto grid max-w-5xl gap-4">
            <div className="flex items-center justify-between">
              <h2 className="t-title-2">Charging</h2>
              <button ref={closeBtn} type="button" aria-label="Close" onClick={() => setOpen(false)} className="press grid size-11 place-items-center rounded-full border">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <XrayCar fallback={{ battery: info.battery, range: info.range }} climateKw={info.climateKw} preview={preview ? "charging" : undefined} />
            <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
              <div className="rounded-[20px] border bg-surface-1 p-4">
                <p className="t-footnote mb-2 text-text-2">Charge curve, drawing as it happens</p>
                <Curve points={pts.current.map((p) => ({ ...p }))} />
              </div>
              <div className="grid gap-4">
                <ChargeBy firstDrive={info.firstDrive} preview={preview} />
                <div className="rounded-[20px] border bg-surface-1 p-4">
                  <p className="t-footnote text-text-2">Cost so far, an estimate</p>
                  <p className="t-title-1 figure">{cost == null ? "–" : `$${cost.toFixed(2)}`}</p>
                  <p className="t-footnote text-text-2">
                    {added != null ? `${added.toFixed(1)} kWh` : "No energy reading yet"}
                    {info.rate != null ? ` at $${info.rate.toFixed(3)} a kWh, the home price` : ""}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
