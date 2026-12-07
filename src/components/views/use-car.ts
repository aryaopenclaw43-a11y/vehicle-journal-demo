"use client";

import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";
import type { CarSnapshot } from "@/server/snapshot";

/**
 * The one client hook every view uses: the server snapshot merged with the live values. Live wins when it exists; otherwise
 * the saved value is used and `live` is false so a view can say "saved value".
 */
export function useCar(s: CarSnapshot, { savedOnly = false }: { savedOnly?: boolean } = {}) {
  const { snap } = useLive();
  const v = (k: string) => savedOnly ? undefined : snap?.values[k]?.value;
  const liveBattery = num(v("battery_level"));
  const state = v("state") ?? null;
  const charging = state === "charging";
  const driving = state === "driving";
  const kw = num(v("charger_power"));
  return {
    live: liveBattery != null,
    battery: liveBattery ?? s.saved.battery,
    range: num(v("rated_battery_range_km")) ?? s.saved.range,
    state,
    charging,
    driving,
    plugged: v("plugged_in") === "true",
    kw,
    speed: num(v("speed")),
    outside: num(v("outside_temp")) ?? s.saved.outside,
    inside: num(v("inside_temp")) ?? s.saved.inside,
    climateOn: v("is_climate_on") === "true",
    doorOpen: v("doors_open") == null ? null : v("doors_open") === "true",
    tires: { fl: num(v("tpms_pressure_fl")) ?? s.saved.tires.fl, fr: num(v("tpms_pressure_fr")) ?? s.saved.tires.fr, rl: num(v("tpms_pressure_rl")) ?? s.saved.tires.rl, rr: num(v("tpms_pressure_rr")) ?? s.saved.tires.rr },
    lat: num(v("latitude")),
    lon: num(v("longitude")),
    savedAt: s.saved.atLabel,
    snapshot: s,
  };
}
export type Car = ReturnType<typeof useCar>;
