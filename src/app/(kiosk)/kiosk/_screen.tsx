"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { X } from "lucide-react";

import { Car3D } from "@/components/car-3d";
import { useLive } from "@/components/live/live-provider";
import { num, plugStatus } from "@/lib/car";
import { useDiscreet, useMotionAllowed } from "@/lib/motion-pref";
import { type roomClock, roomTime } from "@/lib/demo-clock";

import { ClockFace, type Face, FacePicker, FlipDotFace, Garage3DFace, HologramFace } from "./_faces";
import { CommandCentre } from "./_command";

const DIM_AFTER_MS = 5 * 60_000;

/**
 * A wall-display view: battery, range, the car, the time and today's numbers. After 5 minutes without a touch or key
 * press the screen dims. The content drifts a few pixels every minute so nothing stays on the same pixels all day.
 */
export function KioskScreen({ fallback, today, face = "classic", attention = null, departure = null, clock, day }: { fallback: { battery: number | null; range: number | null }; today: { km: number; kwh: number } | null; face?: Face; attention?: string | null; departure?: string | null; clock: ReturnType<typeof roomClock>; day: string }) {
  const { snap } = useLive();
  const router = useRouter();
  const v = (k: string) => snap?.values[k]?.value;
  const motion = useMotionAllowed();
  const discreet = useDiscreet();
  const [now, setNow] = useState(clock.now);
  const [dim, setDim] = useState(false);
  const [drift, setDrift] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    const refresh = window.setInterval(() => router.refresh(), 5 * 60_000);
    let idle = window.setTimeout(() => setDim(true), DIM_AFTER_MS);
    const wake = () => {
      setDim(false);
      window.clearTimeout(idle);
      idle = window.setTimeout(() => setDim(true), DIM_AFTER_MS);
    };
    const moveEvents = ["pointerdown", "pointermove", "keydown", "touchstart", "journal-kiosk-wake"] as const;
    for (const e of moveEvents) window.addEventListener(e, wake, { passive: true });
    const wander = motion ? window.setInterval(() => setDrift({ x: Math.round((Math.random() - 0.5) * 40), y: Math.round((Math.random() - 0.5) * 30) }), 60_000) : undefined;
    return () => {
      window.clearInterval(tick);
      window.clearInterval(refresh);
      window.clearInterval(wander);
      window.clearTimeout(idle);
      for (const e of moveEvents) window.removeEventListener(e, wake);
    };
  }, [router, motion]);

  useEffect(() => {
    document.documentElement.dataset.motion = motion ? "on" : "off";
    return () => { delete document.documentElement.dataset.motion; };
  }, [motion]);

  const battery = num(v("battery_level")) ?? fallback.battery;
  const range = num(v("rated_battery_range_km")) ?? fallback.range;
  const state = v("state");
  const plug = plugStatus(v("plugged_in"), v("charger_voltage"), v("charger_power"));
  const charging = state === "charging";
  const limit = num(v("charge_limit_soc"));
  const pct = Math.max(0, Math.min(100, battery ?? 0));
  const asleep = state === "asleep" || state === "offline" || state === "suspended";
  const status = charging ? "Charging" : state === "driving" ? "Driving" : plug === "not plugged in" ? "Parked" : "Plugged in";

  const { hour, hourMinute, label } = roomTime(now, clock);
  const common = {
    clock: label,
    day,
    motion,
    pct,
    battery,
    range,
    limit,
    status,
    plugged: plug !== "not plugged in",
    charging,
    asleep,
    dim,
    drift: motion ? drift : { x: 0, y: 0 },
    today,
    attention: discreet ? "Hidden in privacy mode" : attention,
    departure: discreet ? null : departure,
    lateDim: hour >= 22 || hour < 6,
  };
  if (face === "hologram") return <HologramFace c={common} />;
  if (face === "clock") return <ClockFace c={common} />;
  if (face === "flipdot") return <FlipDotFace c={common} hourMinute={hourMinute} />;
  if (face === "garage3d") return <Garage3DFace c={common} />;
  if (face === "command") return <CommandCentre readings={common} discreet={discreet} />;

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden p-6" style={{ filter: dim ? "brightness(0.35)" : undefined, transition: motion ? "filter 1.5s ease" : undefined }}>
      <Link href="/" aria-label="Leave the kiosk screen" className="press absolute top-[calc(16px+env(safe-area-inset-top))] right-4 grid size-11 place-items-center rounded-full text-text-3 hover:bg-surface-3">
        <X className="size-6" aria-hidden />
      </Link>
      <div className="flex w-full max-w-5xl flex-col items-center gap-8 md:flex-row md:justify-between" style={{ transform: motion ? `translate(${drift.x}px, ${drift.y}px)` : undefined, transition: motion ? "transform 4s ease" : undefined }}>
        <div className="flex flex-col items-center gap-2 text-center md:items-start md:text-left">
          <p className="figure font-semibold tracking-tight" style={{ fontSize: "clamp(64px, 12vw, 140px)", lineHeight: 1 }}>
            {label}
          </p>
          <p className="t-title-2 text-text-2">{day}</p>
          <p className="t-title-1 mt-6">
            <span className="figure">{battery == null ? "–" : Math.round(battery)}</span>
            <span className="unit text-text-2">%</span>
            <span className="t-headline ml-3 text-text-2">{status}</span>
          </p>
          <p className="t-title-2 text-text-2">
            {range == null ? "–" : `${Math.round(range)} km of range`}
            {limit ? ` · limit ${limit}%` : ""}
          </p>
          {today && (
            <p className="t-headline mt-4 text-text-2">
              Today: {today.km < 10 ? today.km.toFixed(1) : Math.round(today.km)} km driven · {today.kwh < 10 ? today.kwh.toFixed(1) : Math.round(today.kwh)} kWh charged
            </p>
          )}
        </div>
        <div className="w-full max-w-md" style={{ opacity: asleep ? 0.35 : 1 }}>
          <Car3D percent={pct} limit={limit} plugged={plug !== "not plugged in"} charging={charging} label={battery == null ? "Car, battery reading unavailable" : `Car, battery ${Math.round(pct)} percent`} />
        </div>
      </div>
      <FacePicker face="classic" />
    </div>
  );
}
