import { sunTimes } from "@/lib/sun";

const DUSK_MS = 20 * 60_000;

/** Amount of the day photo that is visible. The force option is shared with the existing picture views. */
export function cabinDaylight(now: number, force?: string) {
  if (force === "day") return 1;
  if (force === "night") return 0;
  if (force === "dusk") return 0.3;
  const sun = sunTimes(new Date(now));
  if (!sun || now < sun.sunrise.getTime()) return 0;
  return Math.max(0, Math.min(1, 1 - (now - sun.sunset.getTime()) / DUSK_MS));
}
