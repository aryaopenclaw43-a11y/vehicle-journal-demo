import "server-only";

import type { Answer } from "../ask";
import { getAllDrives, localDay } from "../drive-data";
import type { DriveItem } from "../drives";
import { read } from "../db";
import { getDailyKm, TZ } from "../journal-data";
import { carId } from "../live";
import { daysBetween, drivesHref, inDays, km1, num } from "./ctx";
import type { Ctx, Question, Range } from "./types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

async function drivesIn(r: Range): Promise<DriveItem[]> {
  return (await getAllDrives()).filter((d) => inDays(localDay(d.start), r));
}

const none = (c: Ctx, href = "/drives"): Answer => ({ ok: true, headline: `No drives ${c.range.phrase}.`, lines: ["TeslaMate recorded no drive in that period."], href });

/** Weekday and clock parts of an instant in Demo region. */
function clock(d: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "0";
  return { dow: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")), minute: (Number(get("hour")) % 24) * 60 + Number(get("minute")) };
}
const hm = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  const m = Math.round(min % 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
};
const hourName = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? "a.m." : "p.m."}`;

export const DRIVING: Question[] = [
  {
    id: "drv-km",
    category: "driving",
    text: "How many km did I drive {period}?",
    keywords: "distance kilometres driven total",
    blank: "period",
    async answer(c) {
      const d = await drivesIn(c.range);
      if (!d.length) return none(c);
      const km = d.reduce((s, x) => s + x.km, 0);
      return {
        ok: true,
        headline: `${km1(km)} driven ${c.range.phrase}`,
        lines: [`${d.length} ${d.length === 1 ? "drive" : "drives"}`, "Distance of the drives TeslaMate recorded."],
        math: [{ label: "Drives counted", value: String(d.length) }, { op: "=", label: "Sum of their distances", value: km1(km), note: "drives under 0.2 km are ignored, as on the Drives page" }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "drv-count",
    category: "driving",
    text: "How many drives did I make {period}?",
    keywords: "trips number count",
    blank: "period",
    async answer(c) {
      const d = await drivesIn(c.range);
      return {
        ok: true,
        headline: `${d.length} ${d.length === 1 ? "drive" : "drives"} ${c.range.phrase}`,
        lines: d.length ? [`${km1(d.reduce((s, x) => s + x.km, 0))} in total`] : ["TeslaMate recorded no drive in that period."],
        math: [{ op: "=", label: "Drives of 0.2 km or more", value: String(d.length) }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "drv-time",
    category: "driving",
    text: "How long did I spend driving {period}?",
    keywords: "hours minutes duration time behind the wheel",
    blank: "period",
    async answer(c) {
      const d = await drivesIn(c.range);
      if (!d.length) return none(c);
      const min = d.reduce((s, x) => s + x.minutes, 0);
      const h = Math.floor(min / 60);
      return {
        ok: true,
        headline: `${h ? `${h} h ` : ""}${Math.round(min % 60)} min driving ${c.range.phrase}`,
        lines: [`${d.length} ${d.length === 1 ? "drive" : "drives"}`, `${num(min)} minutes in all`],
        math: [{ label: "Minutes of each drive, added up", value: `${num(min)} min`, note: "from TeslaMate's start and end time of each drive" }, { op: "=", label: "Hours", value: `${num(min / 60, 1)} h` }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "drv-avg-len",
    category: "driving",
    text: "What was my average drive length {period}?",
    keywords: "typical distance per drive mean",
    blank: "period",
    async answer(c) {
      const d = await drivesIn(c.range);
      if (!d.length) return none(c);
      const km = d.reduce((s, x) => s + x.km, 0);
      return {
        ok: true,
        headline: `${km1(km / d.length)} per drive ${c.range.phrase}`,
        lines: [`${km1(km)} over ${d.length} ${d.length === 1 ? "drive" : "drives"}`],
        math: [{ label: "Distance", value: km1(km) }, { op: "÷", label: "Drives", value: String(d.length) }, { op: "=", label: "Average length", value: km1(km / d.length) }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "drv-longest",
    category: "driving",
    text: "What was my longest drive {period}?",
    keywords: "farthest biggest trip record",
    blank: "period",
    async answer(c) {
      const d = await drivesIn(c.range);
      if (!d.length) return none(c);
      const top = [...d].sort((a, b) => b.km - a.km)[0];
      const when = top.start.toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: TZ });
      return {
        ok: true,
        headline: `${km1(top.km)}, ${when}`,
        lines: [`${(top.from ?? "?").split(",")[0]} to ${(top.to ?? "?").split(",")[0]}`, `${top.minutes} min`],
        math: [{ label: "Drives compared", value: String(d.length) }, { op: "=", label: "Longest distance", value: km1(top.km) }],
        href: `/drives/${top.id}`,
      };
    },
  },
  {
    id: "drv-topspeed",
    category: "driving",
    text: "What was my top speed {period}?",
    keywords: "fastest maximum km/h",
    blank: "period",
    async answer(c) {
      const d = (await drivesIn(c.range)).filter((x) => x.speedMax != null);
      if (!d.length) return none(c);
      const top = [...d].sort((a, b) => (b.speedMax as number) - (a.speedMax as number))[0];
      return {
        ok: true,
        headline: `${Math.round(top.speedMax as number)} km/h ${c.range.phrase}`,
        lines: [`${top.start.toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric", timeZone: TZ })}, ${(top.from ?? "?").split(",")[0]} to ${(top.to ?? "?").split(",")[0]}`],
        math: [{ label: "Highest speed TeslaMate saw in any drive", value: `${Math.round(top.speedMax as number)} km/h`, note: "TeslaMate keeps the top speed of each drive" }],
        href: `/drives/${top.id}`,
      };
    },
  },
  {
    id: "drv-avgspeed",
    category: "driving",
    text: "What was my average speed {period}?",
    keywords: "mean km/h pace",
    blank: "period",
    async answer(c) {
      const d = (await drivesIn(c.range)).filter((x) => x.minutes > 0);
      if (!d.length) return none(c);
      const km = d.reduce((s, x) => s + x.km, 0);
      const h = d.reduce((s, x) => s + x.minutes, 0) / 60;
      return {
        ok: true,
        headline: `${num(km / h, 1)} km/h ${c.range.phrase}`,
        lines: ["Distance divided by time at the wheel, with stops inside a drive counted."],
        math: [{ label: "Distance", value: km1(km) }, { op: "÷", label: "Time driving", value: `${num(h, 2)} h` }, { op: "=", label: "Average speed", value: `${num(km / h, 1)} km/h` }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "drv-bestday",
    category: "driving",
    text: "Which day did I drive the most {period}?",
    keywords: "busiest day highest km",
    blank: "period",
    async answer(c) {
      const d = await drivesIn(c.range);
      if (!d.length) return none(c);
      const by = new Map<string, { km: number; n: number }>();
      for (const x of d) {
        const k = localDay(x.start);
        const cur = by.get(k) ?? { km: 0, n: 0 };
        by.set(k, { km: cur.km + x.km, n: cur.n + 1 });
      }
      const days = [...by].sort((a, b) => b[1].km - a[1].km);
      const [day, v] = days[0];
      return {
        ok: true,
        headline: `${new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}, ${km1(v.km)}`,
        lines: [`${v.n} ${v.n === 1 ? "drive" : "drives"}`, ...days.slice(1, 3).map(([dd, vv]) => `Next: ${dd}, ${km1(vv.km)}`)],
        math: [{ label: "Days with driving", value: String(days.length) }, { op: "=", label: "Most km in one day", value: km1(v.km) }],
        href: drivesHref({ from: day, to: day }),
        mapHref: `/?view=map&day=${day}`,
      };
    },
  },
  {
    id: "drv-weekday",
    category: "driving",
    text: "Which weekday do I drive the most?",
    keywords: "monday tuesday day of week busiest",
    async answer() {
      const all = await getAllDrives();
      if (!all.length) return { ok: true, headline: "No drives recorded yet.", lines: [] };
      const km = Array<number>(7).fill(0);
      const n = Array<number>(7).fill(0);
      for (const x of all) {
        const w = clock(x.start).dow;
        km[w] += x.km;
        n[w] += 1;
      }
      const order = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => km[b] - km[a]);
      return {
        ok: true,
        headline: `${WEEKDAYS[order[0]]}: ${km1(km[order[0]])} in ${n[order[0]]} drives`,
        lines: order.slice(1, 4).map((w) => `${WEEKDAYS[w]}: ${km1(km[w])} in ${n[w]} drives`),
        math: [...order.map((w) => ({ label: WEEKDAYS[w], value: km1(km[w]), note: `${n[w]} drives` })), { op: "=" as const, label: "All drives ever recorded", value: String(all.length) }],
        href: "/drives/patterns",
      };
    },
  },
  {
    id: "drv-starthour",
    category: "driving",
    text: "What time of day do I usually start driving?",
    keywords: "morning evening hour when usual",
    async answer() {
      const all = await getAllDrives();
      if (!all.length) return { ok: true, headline: "No drives recorded yet.", lines: [] };
      const mins = all.map((x) => clock(x.start).minute).sort((a, b) => a - b);
      const median = mins.length % 2 ? mins[(mins.length - 1) / 2] : (mins[mins.length / 2 - 1] + mins[mins.length / 2]) / 2;
      const hours = Array<number>(24).fill(0);
      for (const m of mins) hours[Math.floor(m / 60)] += 1;
      const top = hours.indexOf(Math.max(...hours));
      return {
        ok: true,
        headline: `Most often around ${hourName(top)}; the middle start time is ${hm(median)}`,
        lines: [`${hours[top]} of ${mins.length} drives start between ${hourName(top)} and ${hourName((top + 1) % 24)}.`, "Half of all drives start before the middle time and half after."],
        math: [{ label: "Drives", value: String(mins.length) }, { label: "Busiest hour", value: `${hourName(top)} (${hours[top]} drives)` }, { op: "=", label: "Middle start time (median)", value: hm(median) }],
        href: "/drives/patterns",
      };
    },
  },
  {
    id: "drv-idle-days",
    category: "driving",
    text: "How many days did the car not move {period}?",
    keywords: "parked unused still stationary no driving",
    blank: "period",
    async answer(c) {
      const [d, daily] = await Promise.all([drivesIn(c.range), getDailyKm()]);
      const all = await getAllDrives();
      const first = all.length ? localDay(all[all.length - 1].start) : c.now;
      const from = c.range.from < first ? first : c.range.from;
      const to = c.range.to > c.now ? c.now : c.range.to;
      if (from > to) return none(c);
      const moved = new Set(d.map((x) => localDay(x.start)));
      const unknown = new Set(daily.filter((x) => x.unrecorded > 0.5 && !moved.has(x.day)).map((x) => x.day));
      const total = daysBetween(from, to) + 1;
      let idle = 0;
      let unsure = 0;
      for (let i = 0; i < total; i++) {
        const day = new Date(Date.parse(`${from}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
        if (moved.has(day)) continue;
        if (unknown.has(day)) unsure += 1;
        else idle += 1;
      }
      return {
        ok: true,
        headline: `${idle} ${idle === 1 ? "day" : "days"} without a drive ${c.range.phrase}`,
        lines: [`Out of ${total} days`, ...(unsure ? [`${unsure} more ${unsure === 1 ? "day" : "days"} are unknown: TeslaMate was off and the odometer shows the car moved.`] : [])],
        math: [{ label: "Days in the period", value: String(total) }, { op: "−", label: "Days with a drive", value: String(moved.size) }, { op: "−", label: "Days TeslaMate missed", value: String(unsure), note: "the odometer rose but no drive was saved" }, { op: "=", label: "Days the car did not move", value: String(idle) }],
        href: drivesHref({ from, to }),
      };
    },
  },
  {
    id: "drv-total",
    category: "driving",
    text: "How many km have I driven since I got the car?",
    keywords: "odometer lifetime total ever",
    async answer() {
      const [o] = await read<{ odo: number | null; first: number | null }>("select max(odometer)::float as odo, min(odometer)::float as first from positions where car_id = $1", [carId]);
      const all = await getAllDrives();
      const rec = all.reduce((s, x) => s + x.km, 0);
      if (o?.odo == null) return { ok: true, headline: "No odometer reading saved yet.", lines: [] };
      const since = all.length ? localDay(all[all.length - 1].start) : "";
      return {
        ok: true,
        headline: `${num(o.odo)} km on the odometer`,
        lines: [`TeslaMate has recorded ${km1(rec)} in ${all.length} drives${since ? ` since ${since}` : ""}.`, "TeslaMate cannot see what the car did before it began recording."],
        math: [{ label: "Odometer now", value: `${num(o.odo)} km` }, { label: "Odometer at the first reading", value: `${num(o.first ?? 0)} km` }, { op: "=", label: "Recorded by TeslaMate", value: km1(rec), note: "sum of every drive" }],
        href: "/drives",
      };
    },
  },
  {
    id: "drv-compare",
    category: "driving",
    text: "How does {period} compare with the period before it, in km?",
    keywords: "versus change difference growth earlier previous",
    blank: "period",
    defaultPeriod: "this_week",
    async answer(c) {
      const prev = c.range.prev;
      if (!prev) return { ok: true, headline: "There is no earlier period to compare with.", lines: ["Pick a period other than all time."] };
      const [a, b] = await Promise.all([drivesIn(c.range), drivesIn(prev)]);
      const ka = a.reduce((s, x) => s + x.km, 0);
      const kb = b.reduce((s, x) => s + x.km, 0);
      const diff = ka - kb;
      const pct = kb > 0 ? (diff / kb) * 100 : null;
      return {
        ok: true,
        headline: `${km1(ka)} ${c.range.phrase}, ${diff >= 0 ? "up" : "down"} ${km1(Math.abs(diff))}${pct != null ? ` (${num(Math.abs(pct))}%)` : ""}`,
        lines: [`Before it (${prev.from} to ${prev.to}): ${km1(kb)}`, `${a.length} drives now against ${b.length} then.`],
        math: [{ label: `${c.range.from} to ${c.range.to}`, value: km1(ka) }, { op: "−", label: `${prev.from} to ${prev.to}`, value: km1(kb), note: "the same number of days, just before" }, { op: "=", label: "Difference", value: `${diff >= 0 ? "+" : "−"}${km1(Math.abs(diff))}` }],
        href: drivesHref(c.range),
      };
    },
  },
];
