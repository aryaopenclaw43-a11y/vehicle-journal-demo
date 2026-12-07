import "server-only";

import { fitWeatherEfficiency, weatherIndex } from "@/lib/weather-efficiency";

import { read } from "./db";
import { getAllDrives, localDay } from "./drive-data";
import { carId } from "./live";
import { getOdometer, getService } from "./home";
import { today } from "./journal-data";
import { getHighwaySigns } from "./money-instruments";

const dayMs = (d: string) => Date.parse(`${d}T12:00:00Z`);

export type AstroData = {
  loanDays: number | null;
  insuranceDays: number | null;
  /** The smallest distance left to any service item that has a kilometre interval, negative when overdue. */
  serviceKm: number | null;
  serviceLabel: string | null;
  season: "winter" | "spring" | "summer" | "autumn";
};

/** The car's own cycles for the astronomical clock (work order 8, item 101). Every value is optional: a dial with no data says so instead of guessing. */
export async function getAstroData(): Promise<AstroData> {
  const [signs, odometer] = await Promise.all([getHighwaySigns().catch(() => []), getOdometer().catch(() => null)]);
  const services = await getService(odometer).catch(() => []);
  let serviceKm: number | null = null;
  let serviceLabel: string | null = null;
  for (const s of services) {
    if (s.everyKm == null || s.lastKm == null || odometer == null) continue;
    const left = Math.round(s.lastKm + s.everyKm - odometer);
    if (serviceKm == null || left < serviceKm) {
      serviceKm = left;
      serviceLabel = s.label;
    }
  }
  const month = new Date(`${today()}T12:00:00Z`).getUTCMonth();
  const season = month === 11 || month < 2 ? "winter" : month < 5 ? "spring" : month < 8 ? "summer" : "autumn";
  return {
    loanDays: signs.find((s) => s.id === "loan")?.days ?? null,
    insuranceDays: signs.find((s) => s.id === "insurance")?.days ?? null,
    serviceKm,
    serviceLabel,
    season,
  };
}

export type WindData = {
  /** Average weather-adjusted index over the last seven days (100 is normal for the weather), or null when there are no readings. */
  index: number | null;
  drives: number;
  /** Fit quality is reported as the number of drives behind the winter curve. */
  samples: number | null;
};

/** The last seven days' fair comparison index for the wind tunnel (item 97). */
export async function getWindData(): Promise<WindData> {
  const all = await getAllDrives().catch(() => []);
  const fit = fitWeatherEfficiency(all);
  if (!fit) return { index: null, drives: 0, samples: null };
  const now = dayMs(today());
  const scores = all
    .filter((d) => (now - dayMs(localDay(d.start))) / 86_400_000 <= 7)
    .flatMap((d) => {
      const v = weatherIndex(fit, d);
      return v == null ? [] : [{ v, km: d.km }];
    });
  if (!scores.length) return { index: null, drives: 0, samples: fit.samples };
  const km = scores.reduce((s, r) => s + r.km, 0);
  return { index: scores.reduce((s, r) => s + r.v * r.km, 0) / km, drives: scores.length, samples: fit.samples };
}

export type FlightFrame = { t: number; speed: number; elevation: number | null; pitch: number; heading: number | null; battery: number | null; kw: number | null };

/**
 * The last completed drive as about 120 evenly spaced frames for the flight deck replay (work order 8, item 98): speed in km/h, elevation in metres (where recorded),
 * pitch in degrees from the climb over the previous frames (clamped to 15), heading from the change in position, battery percent and power in kW.
 * Pitch is the road's grade, not a measured tilt, and is zero where elevation is missing.
 */
export async function getFlightReplay(): Promise<{ day: string; frames: FlightFrame[] } | null> {
  const [drive] = await read<{ id: number; start: Date }>(
    "select id, start_date as start from drives where car_id = $1 and end_date is not null order by start_date desc limit 1",
    [carId],
  );
  if (!drive) return null;
  const rows = await read<{ date: Date; elevation: number | null; speed: number | null; power: number | null; battery_level: number | null; latitude: number; longitude: number }>(
    "select date, elevation::float as elevation, speed::float as speed, power::float as power, battery_level, latitude::float as latitude, longitude::float as longitude from positions where drive_id = $1 and car_id = $2 order by date, id",
    [drive.id, carId],
  );
  if (rows.length < 5) return null;
  const step = Math.max(1, Math.floor(rows.length / 120));
  const picked = rows.filter((_, i) => i % step === 0);
  const frames = picked.map((p, i): FlightFrame => {
    const prev = picked[Math.max(0, i - 2)];
    const dy = (p.latitude - prev.latitude) * 110_570;
    const dx = (p.longitude - prev.longitude) * 111_320 * Math.cos((p.latitude * Math.PI) / 180);
    const dist = Math.hypot(dx, dy);
    const climb = p.elevation != null && prev.elevation != null ? p.elevation - prev.elevation : null;
    const pitch = climb != null && dist > 5 ? Math.max(-15, Math.min(15, (Math.atan2(climb, dist) * 180) / Math.PI)) : 0;
    return {
      t: p.date.getTime(),
      speed: Math.max(0, p.speed ?? 0),
      elevation: p.elevation,
      pitch,
      heading: dist > 3 ? (((Math.atan2(dx, dy) * 180) / Math.PI) + 360) % 360 : null,
      battery: p.battery_level,
      kw: p.power,
    };
  });
  return { day: localDay(drive.start), frames };
}

export type StageDate = { id: string; label: string; at: number; state: "earned" | "planned" | "later"; date: string | null };

/**
 * When each Garage stage is reached (work order 7 Q1, unlock dates). Earned stages carry no date, because the Journal does not record the day a percentage was
 * crossed. Later stages get the date of the planned bank payment that takes the paid-off share past the stage's percentage, counting scheduled payments only
 * (no lump sums), so it is the latest the stage could arrive on the plan. A stage the plan never reaches is "later" with no date.
 */
export async function getStageDates(): Promise<{ pct: number | null; stages: StageDate[] }> {
  const { STAGES } = await import("@/app/(app)/_views/garage/stages");
  const { loanSchedule } = await import("@/lib/loan");
  const { getHomeMoney } = await import("./money");
  const money = await getHomeMoney().catch(() => null);
  if (!money) return { pct: null, stages: [] };
  const goal = money.goal;
  const pct = goal.total > 0 ? (goal.paidOff / goal.total) * 100 : null;
  const rows = loanSchedule(goal.loan).filter((r) => r.date > money.asOf);
  let paid = goal.paidOff;
  const reach = rows.map((r) => {
    paid += r.payment;
    return { date: r.date, pct: goal.total > 0 ? (paid / goal.total) * 100 : 0 };
  });
  const stages = STAGES.map((s): StageDate => {
    if (pct != null && pct >= s.at) return { id: s.id, label: s.label, at: s.at, state: "earned", date: null };
    const hit = reach.find((r) => r.pct >= s.at);
    return { id: s.id, label: s.label, at: s.at, state: hit ? "planned" : "later", date: hit?.date ?? null };
  });
  return { pct, stages };
}
