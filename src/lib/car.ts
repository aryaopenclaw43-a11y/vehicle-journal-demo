// Plain-language helpers shared by server and browser.

export type PlugKind = "120 V" | "240 V" | "DC fast" | "plugged in" | "not plugged in";

/** Classifies a charge by voltage and power. Same rules everywhere in the app. */
export function chargeKind(volts: number | null | undefined, kw: number | null | undefined): Exclude<PlugKind, "plugged in" | "not plugged in"> | null {
  if ((kw ?? 0) > 25 || (volts ?? 0) > 300) return "DC fast";
  if (volts == null || volts <= 0) return null;
  if (volts < 150) return "120 V";
  if (volts >= 180 && volts <= 260) return "240 V";
  return null;
}

export function plugStatus(pluggedIn: string | undefined, volts: string | undefined, kw: string | undefined): PlugKind {
  if (pluggedIn !== "true") return "not plugged in";
  return chargeKind(num(volts), num(kw)) ?? "plugged in";
}

const STATES: Record<string, string> = {
  online: "Awake and parked",
  asleep: "Asleep",
  suspended: "Falling asleep",
  offline: "Offline",
  driving: "Driving",
  charging: "Charging",
  updating: "Installing an update",
  start: "Starting up",
};

export function stateLabel(state: string | undefined) {
  if (!state) return "Unknown";
  return STATES[state] ?? state.charAt(0).toUpperCase() + state.slice(1);
}

export function num(v: string | number | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** "3 min ago", "2 h ago", "yesterday at 9:14 p.m." */
export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "never";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "unknown";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  // Relative only: browsers may carry older time-zone data than the server.
  const d = Math.round(h / 24);
  return d === 1 ? "a day ago" : `${d} days ago`;
}
