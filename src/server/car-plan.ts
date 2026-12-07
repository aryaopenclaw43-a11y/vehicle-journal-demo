import "server-only";

import { getGlance } from "./car-glance";
import { read } from "./db";
import { getChargingHealth, getEfficiencyScatter } from "./health-extra";
import { getDailyKm, getUberKmByDay, TZ, today } from "./journal-data";
import { carId } from "./live";
import { awayNote } from "@/lib/away-mode";
import { awayDays } from "./away";

// Milestone 3, items C1 and C2: what tomorrow needs, and winter morning advice. Advice only: nothing here controls the car.

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const WEEKDAY = new Intl.DateTimeFormat("en-CA", { weekday: "long", timeZone: "UTC" });
const clock = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  return `${h % 12 || 12}:${String(Math.round(min % 60)).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
};

/** Wh/km at a temperature from the fitted curve, held flat outside the temperatures actually driven. */
function whAt(curve: { x: number; y: number }[], t: number): { wh: number; outside: boolean } | null {
  if (curve.length < 2) return null;
  const pts = [...curve].sort((a, b) => a.x - b.x);
  if (t <= pts[0].x) return { wh: pts[0].y, outside: t < pts[0].x - 0.5 };
  if (t >= pts[pts.length - 1].x) return { wh: pts[pts.length - 1].y, outside: t > pts[pts.length - 1].x + 0.5 };
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i].x) {
      const f = (t - pts[i - 1].x) / (pts[i].x - pts[i - 1].x || 1);
      return { wh: pts[i - 1].y + f * (pts[i].y - pts[i - 1].y), outside: false };
    }
  }
  return null;
}

export type TomorrowPlan = {
  weekday: string;
  /** "enough" | "plug" | "unknown" */
  verdict: "enough" | "plug" | "unknown";
  line: string;
  math: { label: string; value: string; op?: "+" | "−" | "×" | "÷" | "=" }[];
  winter: null | {
    low: number;
    rangeKm: number | null;
    firstDrive: string | null;
    preheatAt: string | null;
    minutes: number;
    text: string;
  };
};

export async function getTomorrowPlan(): Promise<TomorrowPlan | null> {
  const tomorrow = addDays(today(), 1);
  const weekday = WEEKDAY.format(new Date(`${tomorrow}T12:00:00Z`));
  const sameDays = Array.from({ length: 8 }, (_, i) => addDays(tomorrow, -7 * (i + 1)));
  // Away days (Settings > Away mode) are left out of the usual first drive only; the usual km above stays as it was.
  const away = await awayDays();
  const awayLeft = sameDays.filter((d) => away.has(d)).length;

  const [daily, uber, temps, scatter, health, glance, firsts] = await Promise.all([
    getDailyKm(),
    getUberKmByDay(),
    read<{ h: number; t: number }>(
      "select extract(hour from at at time zone $1)::int as h, temp_c::float as t from journal.weather_hourly where (at at time zone $1)::date = $2::date",
      [TZ, tomorrow],
    ),
    getEfficiencyScatter(),
    getChargingHealth(),
    getGlance().catch(() => null),
    read<{ day: string; mins: number }>(
      `select d::text as day, (extract(hour from first) * 60 + extract(minute from first))::float as mins
         from (select (start_date at time zone 'utc' at time zone $2)::date as d, min(start_date at time zone 'utc' at time zone $2) as first
                 from drives where car_id = $1 and start_date > now() - interval '70 days' group by 1) x`,
      [carId, TZ],
    ),
  ]);

  // C1: the usual km for that weekday (own driving apart from Uber) plus the Uber pattern for that weekday.
  const recorded = new Map(daily.map((d) => [d.day, d.recorded + d.unrecorded]));
  const uberKm = new Map(uber.map((u) => [u.day, u.km]));
  const usual = median(sameDays.map((d) => Math.max(0, (recorded.get(d) ?? 0) - (uberKm.get(d) ?? 0)))) ?? 0;
  const uberUsual = median(sameDays.map((d) => uberKm.get(d) ?? 0)) ?? 0;
  const km = usual + uberUsual;

  const day = temps.filter((t) => t.h >= 6 && t.h <= 22);
  const avgT = day.length ? day.reduce((s, t) => s + t.t, 0) / day.length : null;
  const low = temps.length ? Math.min(...temps.map((t) => t.t)) : null;
  const eff = avgT != null ? whAt(scatter.curve, avgT) : null;
  const medWh = median(scatter.points.map((p) => p.y));
  const wh = eff?.wh ?? medWh;
  const usable = health.usable;
  const battery = glance?.batteryPercent ?? null;
  const limit = glance?.chargeLimitPercent ?? null;
  const plugged = glance?.pluggedIn === true;
  // If it is plugged in, assume it will reach the charge limit overnight.
  const startPct = battery == null ? null : plugged && limit != null ? Math.max(battery, limit) : battery;

  const math: TomorrowPlan["math"] = [
    { label: `Usual km on a ${weekday} (median of 8, apart from Uber)`, value: `${usual.toFixed(0)} km` },
    { op: "+", label: "Uber km on a usual " + weekday, value: `${uberUsual.toFixed(0)} km` },
    { op: "=", label: "Km tomorrow", value: `${km.toFixed(0)} km` },
    { label: avgT != null ? `Forecast daytime temperature` : "Forecast", value: avgT != null ? `${avgT.toFixed(0)} °C` : "not saved yet" },
    { label: "Energy per km at that temperature", value: wh != null ? `${Math.round(wh)} Wh/km${eff?.outside ? " (colder or warmer than you have driven)" : ""}` : "unknown" },
  ];

  let verdict: TomorrowPlan["verdict"] = "unknown";
  let line = `Not enough saved data to say what ${weekday} needs yet.`;
  if (wh != null && usable && startPct != null) {
    const need = (km * wh) / 1000;
    const have = (startPct / 100) * usable;
    const reserve = 0.15 * usable;
    math.push({ op: "=", label: `Energy needed (${km.toFixed(0)} km × ${Math.round(wh)} Wh/km)`, value: `${need.toFixed(1)} kWh` });
    math.push({ label: plugged && limit != null ? `Battery after charging to the ${limit}% limit` : "Battery now", value: `${startPct.toFixed(0)}% of ${usable.toFixed(0)} kWh = ${have.toFixed(1)} kWh` });
    math.push({ op: "−", label: "Keep in reserve (15% of the pack)", value: `${reserve.toFixed(1)} kWh` });
    math.push({ op: "=", label: "Left over", value: `${(have - need - reserve).toFixed(1)} kWh` });
    verdict = have - need - reserve >= 0 ? "enough" : "plug";
    line = verdict === "enough" ? `Enough for tomorrow: about ${km.toFixed(0)} km needs ${need.toFixed(0)} kWh${plugged ? "" : ", and the battery has it"}.` : plugged ? `The charge limit is too low for tomorrow (about ${km.toFixed(0)} km). Raise the limit or leave it plugged in.` : `Plug in tonight: about ${km.toFixed(0)} km needs ${need.toFixed(0)} kWh and the battery would run low.`;
  }

  // C2: winter morning advice, October to April.
  const month = Number(tomorrow.slice(5, 7));
  let winter: TomorrowPlan["winter"] = null;
  if ((month >= 10 || month <= 4) && low != null) {
    const lowWh = whAt(scatter.curve, low)?.wh ?? medWh;
    const rangeKm = lowWh && usable ? (usable * 1000) / lowWh : null;
    const first = median(sameDays.filter((d) => !away.has(d)).map((d) => firsts.find((f) => f.day === d)?.mins).filter((v): v is number => v != null));
    const minutes = low <= -20 ? 30 : low <= -10 ? 20 : low <= 0 ? 15 : 10;
    const preheatAt = first != null ? clock(first - minutes) : null;
    winter = {
      low,
      rangeKm,
      firstDrive: first != null ? clock(first) : null,
      preheatAt,
      minutes,
      text: `Tomorrow's low is ${Math.round(low)} °C${rangeKm ? `, so a full battery goes about ${Math.round(rangeKm)} km` : ""}. ${
        preheatAt ? `Your usual first drive on a ${weekday} is about ${clock(first as number)}${awayLeft ? ` (${awayNote(awayLeft)})` : ""}; start preheating around ${preheatAt} (${minutes} min before).` : `Start preheating about ${minutes} minutes before you leave.`
      }`,
    };
  }
  return { weekday, verdict, line, math, winter };
}

/** G3 (11): the usual first drive of tomorrow's weekday, in minutes after midnight (the median of the last 8 of that weekday). Null when unknown. */
export async function usualFirstDriveMinutes(): Promise<number | null> {
  const tomorrow = addDays(today(), 1);
  const away = await awayDays();
  const sameDays = Array.from({ length: 8 }, (_, i) => addDays(tomorrow, -7 * (i + 1))).filter((d) => !away.has(d));
  const rows = await read<{ day: string; mins: number }>(
    `select d::text as day, (extract(hour from first) * 60 + extract(minute from first))::float as mins
       from (select (start_date at time zone 'utc' at time zone $2)::date as d, min(start_date at time zone 'utc' at time zone $2) as first
               from drives where car_id = $1 and start_date > now() - interval '70 days' group by 1) x`,
    [carId, TZ],
  );
  return median(sameDays.map((d) => rows.find((f) => f.day === d)?.mins).filter((v): v is number => v != null));
}
