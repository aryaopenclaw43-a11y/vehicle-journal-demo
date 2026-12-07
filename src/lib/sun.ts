// Sunrise and sunset from the date and place alone (the NOAA solar equations). Used for the "Automatic at sunset" appearance,
// so it works with no network and gives the same answer on the server and in the browser. Good to about a minute.

const RAD = Math.PI / 180;

/** Fictional map centre, the same point the weather uses. */
export const DEMO_LOCATION = { lat: 0.006, lon: 0.006 };

function eventUtcMinutes(dayOfYear: number, lat: number, lon: number, rising: boolean): number | null {
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const cosH = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(decl)) - Math.tan(lat * RAD) * Math.tan(decl);
  if (cosH > 1 || cosH < -1) return null; // polar night or midnight sun
  const ha = Math.acos(cosH) / RAD;
  return 720 - 4 * (lon + (rising ? ha : -ha)) - eqTime;
}

/** Sunrise and sunset of the local solar day that contains the given moment, as Dates. */
export function sunTimes(at: Date, lat = DEMO_LOCATION.lat, lon = DEMO_LOCATION.lon): { sunrise: Date; sunset: Date } | null {
  // The local calendar day, found from the longitude (15 degrees is one hour).
  const local = new Date(at.getTime() + (lon / 15) * 3_600_000);
  const y = local.getUTCFullYear();
  const doy = Math.floor((Date.UTC(y, local.getUTCMonth(), local.getUTCDate()) - Date.UTC(y, 0, 0)) / 86_400_000);
  const rise = eventUtcMinutes(doy, lat, lon, true);
  const set = eventUtcMinutes(doy, lat, lon, false);
  if (rise == null || set == null) return null;
  // Minutes are counted from midnight UTC of that date; a value past 1440 is simply the next UTC day.
  const base = Date.UTC(y, local.getUTCMonth(), local.getUTCDate());
  return { sunrise: new Date(base + rise * 60_000), sunset: new Date(base + set * 60_000) };
}

/** True from sunset until sunrise. */
export function isNight(at: Date, lat = DEMO_LOCATION.lat, lon = DEMO_LOCATION.lon): boolean {
  const s = sunTimes(at, lat, lon);
  if (!s) return false;
  return at >= s.sunset || at < s.sunrise;
}
