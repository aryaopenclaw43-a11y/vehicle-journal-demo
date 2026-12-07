// Day or night for the picture views (Cabin, Garage). Same rule the Cabin's sky tint already used: 6 a.m. to 6 p.m.
// Demo region time is day. `?light=day` or `?light=night` in the address overrides it, so both pictures can be checked.

export function isDay(hour: number, force?: string | null): boolean {
  if (force === "day") return true;
  if (force === "night") return false;
  return hour >= 6 && hour < 18;
}
