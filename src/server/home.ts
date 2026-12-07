import "server-only";

import { cache } from "react";

import { getAlerts } from "./alerts";
import { read } from "./db";
import { getEarnings, getSettings, sNum, TZ, today } from "./journal-data";
import { carId } from "./live";
import { placeFinder } from "./sessions";

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000) + 1;

/** Money earned on one day: an entry covering several days is spread evenly over them. */
function earnedOn(entries: { start: string; end: string; amount: number }[], day: string) {
  let sum = 0;
  for (const e of entries) if (e.start <= day && day <= e.end) sum += e.amount / daysBetween(e.start, e.end);
  return sum;
}

// ---------- item 16: Today ----------

export type TodayNumbers = {
  km: number;
  earned: number;
  kwh: number;
  avg: { km: number; earned: number; kwh: number };
};

/** Today against the average day of the last 30 (the 30 days before today). */
export async function getToday(day?: string): Promise<TodayNumbers> {
  const now = day ?? today();
  const from = addDays(now, -30);
  const [d, c, entries] = await Promise.all([
    read<{ day: string; km: number }>(
      `select (start_date at time zone 'utc' at time zone $2)::date::text as day,
              sum(greatest(end_km - start_km, 0))::float as km
         from drives
        where car_id = $1 and (start_date at time zone 'utc' at time zone $2)::date >= $3::date
          and ($4::date is null or end_date < (($4::date + 1)::timestamp at time zone $2) at time zone 'UTC')
        group by 1`,
      [carId, TZ, from, day ?? null],
    ),
    read<{ day: string; kwh: number }>(
      `select (start_date at time zone 'utc' at time zone $2)::date::text as day,
              sum(coalesce(charge_energy_used, charge_energy_added, 0))::float as kwh
         from charging_processes
        where car_id = $1 and (start_date at time zone 'utc' at time zone $2)::date >= $3::date
          and ($4::date is null or end_date < (($4::date + 1)::timestamp at time zone $2) at time zone 'UTC')
        group by 1`,
      [carId, TZ, from, day ?? null],
    ),
    day ? Promise.resolve([]) : getEarnings(),
  ]);
  const past = (rows: { day: string; km?: number; kwh?: number }[], key: "km" | "kwh") =>
    rows.filter((r) => r.day < now).reduce((s, r) => s + (r[key] ?? 0), 0) / 30;
  let earnedPast = 0;
  for (let i = 1; i <= 30; i++) earnedPast += earnedOn(entries, addDays(now, -i));
  return {
    km: d.find((r) => r.day === now)?.km ?? 0,
    kwh: c.find((r) => r.day === now)?.kwh ?? 0,
    earned: earnedOn(entries, now),
    avg: { km: past(d, "km"), kwh: past(c, "kwh"), earned: earnedPast / 30 },
  };
}

// ---------- item 17: live trip ----------

export type OpenTrip = { id: number; startedAt: string; startKm: number; startBattery: number | null } | null;

/** The drive TeslaMate has open right now (end_date still empty), if any. */
export async function getOpenTrip(): Promise<OpenTrip> {
  const [d] = await read<{ id: number; start_date: Date; start_km: number | null }>(
    "select id, start_date, start_km::float as start_km from drives where car_id = $1 and end_date is null order by start_date desc limit 1",
    [carId],
  );
  if (!d) return null;
  const [p] = await read<{ battery_level: number | null }>(
    "select battery_level from positions where drive_id = $1 order by date asc limit 1",
    [d.id],
  );
  return { id: d.id, startedAt: d.start_date.toISOString(), startKm: d.start_km ?? 0, startBattery: p?.battery_level ?? null };
}

// ---------- item 18: where the car is ----------

export type Place = {
  lat: number | null;
  lon: number | null;
  heading: number | null;
  name: string | null;
  address: string | null;
  /** The last positions row, used when the live feed is off. */
  at: string | null;
};

/** Place name for the last known position: the owner's Home or School, else a geofence, else the nearest address. */
export async function getPlace(live?: { lat?: number; lon?: number }): Promise<Place> {
  const [last] = await read<{ latitude: number; longitude: number; date: Date }>(
    "select latitude::float as latitude, longitude::float as longitude, date from positions where car_id = $1 order by date desc limit 1",
    [carId],
  );
  const lat = live?.lat ?? last?.latitude ?? null;
  const lon = live?.lon ?? last?.longitude ?? null;
  if (lat == null || lon == null) return { lat: null, lon: null, heading: null, name: null, address: null, at: null };

  // Heading from the last two points, for the marker when the live feed has none.
  const prev = await read<{ latitude: number; longitude: number }>(
    "select latitude::float as latitude, longitude::float as longitude from positions where car_id = $1 order by date desc limit 2",
    [carId],
  );
  let heading: number | null = null;
  if (prev.length === 2) {
    const [a, b] = [prev[1], prev[0]];
    if (Math.abs(a.latitude - b.latitude) + Math.abs(a.longitude - b.longitude) > 1e-5) {
      const y = Math.sin(((b.longitude - a.longitude) * Math.PI) / 180) * Math.cos((b.latitude * Math.PI) / 180);
      const x =
        Math.cos((a.latitude * Math.PI) / 180) * Math.sin((b.latitude * Math.PI) / 180) -
        Math.sin((a.latitude * Math.PI) / 180) * Math.cos((b.latitude * Math.PI) / 180) * Math.cos(((b.longitude - a.longitude) * Math.PI) / 180);
      heading = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    }
  }

  const settings = await getSettings();
  const own = placeFinder(settings)(lat, lon);
  const [geo] = await read<{ name: string }>(
    `select name from geofences
      where (point(longitude, latitude) <@> point($2, $1)) * 1609.344 < greatest(radius, 50)
      order by (point(longitude, latitude) <@> point($2, $1)) limit 1`,
    [lat, lon],
  ).catch(() => []);
  const [addr] = await read<{ display_name: string | null; name: string | null; road: string | null; house_number: string | null; city: string | null }>(
    `select display_name, name, road, house_number, city from addresses
      where (point(longitude, latitude) <@> point($2, $1)) * 1609.344 < 400
      order by (point(longitude, latitude) <@> point($2, $1)) limit 1`,
    [lat, lon],
  ).catch(() => []);
  const street = addr ? [addr.house_number, addr.road].filter(Boolean).join(" ") || addr.name || addr.display_name?.split(",")[0] || null : null;
  const address = addr ? [street, addr.city].filter(Boolean).join(", ") : null;
  return { lat, lon, heading, name: own ?? geo?.name ?? street, address, at: last?.date.toISOString() ?? null };
}

// ---------- item 21: weather strip ----------

const CODES: Record<number, string> = {
  0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Freezing fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
  56: "Freezing drizzle", 57: "Freezing drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain", 71: "Light snow",
  73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Rain showers", 81: "Rain showers", 82: "Heavy showers", 85: "Snow showers", 86: "Heavy snow showers",
  95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};

export type WeatherStrip = { high: number; low: number; conditions: string | null; effect: string | null; code?: number | null; sunrise?: string | null; sunset?: string | null } | null;

/** The existing cached daily forecast, shared by the Home card and dashboard appearance. */
export const getDailyForecast = cache(async () => ({
  high: 8,
  low: 1,
  conditions: "Sample forecast",
  code: 2,
  sunrise: null,
  sunset: null,
}));

/** The range effect uses the owner's range-by-temperature bands from the Winter page. */
export async function getWeatherStrip(bands: { band: number; rangeKm: number | null }[], bestRange: number | null): Promise<WeatherStrip> {
  const { high: forecastHigh, low: forecastLow, conditions, code, sunrise, sunset } = await getDailyForecast();
  let high: number | null = forecastHigh;
  let low: number | null = forecastLow;
  if (high == null || low == null) {
    // Fall back to the hours already stored for today.
    const [h] = await read<{ hi: number | null; lo: number | null }>(
      "select max(temp_c)::float as hi, min(temp_c)::float as lo from journal.weather_hourly where (at at time zone $1)::date = $2::date",
      [TZ, today()],
    );
    high = h?.hi ?? null;
    low = h?.lo ?? null;
    if (high == null || low == null) return null;
  }
  let effect: string | null = null;
  const mid = (high + low) / 2;
  const band = bands.find((b) => b.band === Math.floor(mid / 5) * 5);
  if (band?.rangeKm && bestRange && bestRange > 0) {
    const drop = Math.round((1 - band.rangeKm / bestRange) * 100);
    effect = drop >= 3 ? `Expect about ${drop}% less range than on a mild day.` : "Range should be close to your best.";
  }
  return { high, low, conditions, effect, code, sunrise, sunset };
}

// ---------- item 20: morning brief ----------

export async function getBrief(bat: { percent: number | null; rangeKm: number | null }, weather: WeatherStrip): Promise<{ full: string; short: string }> {
  const alerts = await getAlerts().catch(() => []);
  const parts: string[] = [];
  if (bat.percent != null) parts.push(`The battery is at ${Math.round(bat.percent)}%${bat.rangeKm != null ? `, about ${Math.round(bat.rangeKm)} km of range` : ""}.`);
  if (weather) {
    const d = (n: number) => `${Math.round(n)} °C`.replace("-", "−");
    parts.push(`Today in Demo region: high ${d(weather.high)}, low ${d(weather.low)}${weather.conditions ? `, ${weather.conditions.toLowerCase()}` : ""}.${weather.effect ? ` ${weather.effect}` : ""}`);
  }
  parts.push(alerts.length ? `${alerts.length === 1 ? "One thing needs" : `${alerts.length} things need`} attention: ${alerts.map((a) => a.title.toLowerCase()).join("; ")}.` : "Nothing needs attention.");
  const short = alerts.length ? `${alerts.length} ${alerts.length === 1 ? "thing needs" : "things need"} attention.` : "Nothing needs attention.";
  return { full: parts.join(" "), short };
}

// ---------- item 25: next service due ----------

export type ServiceRow = {
  id: number;
  key: string;
  label: string;
  everyKm: number | null;
  everyMonths: number | null;
  lastOn: string | null;
  lastKm: number | null;
  /** 0 to 1 and beyond: how much of the interval is used up. */
  used: number;
  dueText: string;
};

export async function getService(odometer: number | null): Promise<ServiceRow[]> {
  const rows = await read<{ id: number; key: string; label: string; every_km: number | null; every_months: number | null; last_on: string | null; last_km: number | null }>(
    `select i.id, i.key, i.label, i.every_km, i.every_months,
            l.done_on::text as last_on, l.odometer_km::float as last_km
       from journal.service_items i
       left join lateral (select done_on, odometer_km from journal.service_log where item_id = i.id order by done_on desc, id desc limit 1) l on true
      order by i.sort, i.id`,
  );
  const now = today();
  return rows.map((r) => {
    const km = r.every_km != null && odometer != null && r.last_km != null ? (odometer - r.last_km) / r.every_km : null;
    const months = r.every_months != null && r.last_on ? (Date.parse(`${now}T12:00:00Z`) - Date.parse(`${r.last_on}T12:00:00Z`)) / (30.4375 * 86_400_000) / r.every_months : null;
    const used = Math.max(km ?? 0, months ?? 0);
    let dueText = "Not done yet. Press done today to start counting.";
    if (r.last_on) {
      const kmLeft = r.every_km != null && odometer != null && r.last_km != null ? Math.round(r.last_km + r.every_km - odometer) : null;
      const monthsLeft = r.every_months != null && months != null ? Math.round((1 - months) * r.every_months * 10) / 10 : null;
      const bits = [kmLeft != null ? (kmLeft >= 0 ? `${kmLeft.toLocaleString("en-CA")} km left` : `${Math.abs(kmLeft).toLocaleString("en-CA")} km over`) : null, monthsLeft != null ? (monthsLeft >= 0 ? `${monthsLeft} months left` : `${Math.abs(monthsLeft)} months over`) : null].filter(Boolean);
      dueText = bits.join(" · ");
    }
    return { id: r.id, key: r.key, label: r.label, everyKm: r.every_km, everyMonths: r.every_months, lastOn: r.last_on, lastKm: r.last_km, used: r.last_on ? used : 0, dueText };
  });
}

export async function getOdometer(): Promise<number | null> {
  const [p] = await read<{ odometer: number | null }>("select odometer::float as odometer from positions where car_id = $1 order by date desc limit 1", [carId]);
  return p?.odometer ?? null;
}

// ---------- item 22: notes ----------

export async function getNotes(limit = 3) {
  return read<{ id: number; body: string; at: Date }>("select id, body, created_at as at from journal.notes order by created_at desc, id desc limit $1", [limit]);
}

export async function getSavedTirePressures() {
  const [row] = await read<{ date: Date; fl: number | null; fr: number | null; rl: number | null; rr: number | null }>(
    `select date, tpms_pressure_fl::float as fl, tpms_pressure_fr::float as fr,
            tpms_pressure_rl::float as rl, tpms_pressure_rr::float as rr
       from positions where car_id = $1 and num_nonnulls(tpms_pressure_fl, tpms_pressure_fr, tpms_pressure_rl, tpms_pressure_rr) > 0
       order by date desc limit 1`,
    [carId],
  );
  if (!row) return null;
  const { date, ...values } = row;
  return { values, at: date.toLocaleString("en-CA", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) };
}
