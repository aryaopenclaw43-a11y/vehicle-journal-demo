import "server-only";

import { read } from "./db";
import { carId, snapshot } from "./live";

/** The few numbers a small screen or a phone shortcut needs. No location, no money. */
export async function getGlance() {
  const [p] = await read<{ date: Date; battery_level: number | null; rated_battery_range_km: number | null; odometer: number | null }>(
    "select date, battery_level, rated_battery_range_km, odometer from positions where car_id = $1 order by date desc limit 1",
    [carId],
  );
  const live = snapshot();
  const v = (k: string) => live.values[k]?.value;
  const n = (s: string | undefined) => (s == null || s === "" || Number.isNaN(Number(s)) ? null : Number(s));
  const liveBattery = n(v("battery_level"));
  return {
    batteryPercent: liveBattery ?? p?.battery_level ?? null,
    rangeKm: n(v("rated_battery_range_km")) ?? p?.rated_battery_range_km ?? null,
    state: v("state") ?? null,
    pluggedIn: v("plugged_in") == null ? null : v("plugged_in") === "true",
    charging: v("state") === "charging",
    chargeLimitPercent: n(v("charge_limit_soc")),
    updatedAt: live.values.battery_level?.at ?? live.lastMessageAt ?? p?.date.toISOString() ?? null,
    source: liveBattery != null ? ("live" as const) : ("saved" as const),
  };
}
