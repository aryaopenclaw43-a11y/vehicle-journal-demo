import "server-only";

import { EventEmitter } from "node:events";
import type { LiveSnapshot, LiveValue } from "./live-types";

export const carId = 1;

const events = new EventEmitter();
events.setMaxListeners(40);

// Fixed readings for the fictional vehicle. This module opens no network connection.
const readings = {
  state: "online",
  battery_level: "76",
  usable_battery_level: "75",
  rated_battery_range_km: "345",
  odometer: "14200",
  outside_temp: "5",
  inside_temp: "20",
  latitude: "0.006",
  longitude: "0.006",
  healthy: "true",
  plugged_in: "false",
  tpms_pressure_fl: "2.91",
  tpms_pressure_fr: "2.90",
  tpms_pressure_rl: "2.89",
  tpms_pressure_rr: "2.90",
};

export function getLive() {
  return { events, ...snapshot() };
}

export function snapshot(): LiveSnapshot {
  const at = new Date().toISOString();
  const values: Record<string, LiveValue> = Object.fromEntries(
    Object.entries(readings).map(([key, value]) => [key, { value, at }]),
  );
  return { connected: true, lastMessageAt: at, values };
}
