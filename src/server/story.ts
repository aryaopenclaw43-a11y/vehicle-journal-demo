import "server-only";

import { getSleepDays } from "./car-history";
import { getAllDrives, localDay } from "./drive-data";
import { read } from "./db";
import { getCharges, getSettings, sNum, sStr, today } from "./journal-data";
import { getHomeMoney } from "./money";
import { getEarningRows, share, weeklyEarnings } from "./uber";

/** A piece of a sentence: plain text, or a dollar amount the page can hide. */
export type Bit = string | { amt: number };
export type StoryLine = Bit[];

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const word = (n: number) => (n >= 0 && n <= 20 ? WORDS[n] : String(n));
const hashDay = (day: string, salt: number) => [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0) + salt) >>> 0, 7);
const pick = <T,>(day: string, salt: number, list: T[]) => list[hashDay(day, salt) % list.length];

type DayFacts = { km: number; drives: number; uber: number; temp: number | null; earned: number; sleepH: number | null; charged: number | null; chargeEnd: number | null; endPct: number | null };

async function facts(day: string): Promise<DayFacts | null> {
  const [all, entries, sleep, charges] = await Promise.all([getAllDrives(), getEarningRows(), getSleepDays(14).catch(() => []), getCharges().catch(() => [])]);
  const ds = all.filter((d) => localDay(d.start) === day && d.km >= 0.2).sort((a, b) => a.start.getTime() - b.start.getTime());
  const cs = charges.filter((c) => c.day === day);
  const earned = entries.reduce((s, e) => s + share(e, day, day, "amount") + share(e, day, day, "tips"), 0);
  const sl = sleep.find((s) => s.day === day);
  if (!ds.length && !cs.length && earned <= 0) return null; // silent on days with no data
  let endPct: number | null = null;
  const last = ds[ds.length - 1];
  if (last) {
    const [p] = await read<{ b: number | null }>("select p.battery_level as b from drives d join positions p on p.id = d.end_position_id where d.id = $1", [last.id]).catch(() => []);
    endPct = p?.b ?? null;
  }
  const temps = ds.filter((d) => d.temp != null).map((d) => d.temp as number);
  return {
    km: ds.reduce((s, d) => s + d.km, 0), drives: ds.length, uber: ds.filter((d) => d.tag === "uber").length,
    temp: temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null,
    earned, sleepH: sl ? (sl.asleepPct / 100) * 24 : null,
    charged: cs.length ? cs.reduce((s, c) => s + c.added, 0) : null, chargeEnd: cs.length ? cs[cs.length - 1].endPct : null, endPct,
  };
}

/** The car's diary: up to four short lines in the car's voice, from templates and the day's real numbers. No invented facts. */
export async function diaryFor(day: string): Promise<StoryLine[] | null> {
  const f = await facts(day);
  if (!f) return null;
  const out: StoryLine[] = [];
  if (f.sleepH != null && f.sleepH >= 3) {
    const h = Math.round(f.sleepH);
    out.push([pick(day, 1, [`Slept ${word(h)} hours.`, `${word(h)[0].toUpperCase()}${word(h).slice(1)} hours of sleep, undisturbed.`, `Dozed for ${word(h)} hours.`, `Rested ${word(h)} hours before anything stirred.`, `A ${h >= 14 ? "long" : "decent"} sleep: ${word(h)} hours.`, `Eyes shut for ${word(h)} hours.`])]);
  }
  if (f.drives > 0) {
    const cold = f.temp != null && f.temp < -10 ? " in the deep cold" : f.temp != null && f.temp < 0 ? " in the cold" : f.temp != null && f.temp > 22 ? " in the warmth" : "";
    const km = f.km < 10 ? f.km.toFixed(1) : Math.round(f.km).toString();
    const base = pick(day, 2, [`Drove ${km} km${cold}.`, `${f.drives === 1 ? "One outing" : `${word(f.drives)} outings`}${cold}, ${km} km in all.`, `Covered ${km} km${cold}.`, `Out on the road${cold}: ${km} km.`, `${km} km on the clock today${cold}.`, `Rolled ${km} km${cold ? ` ${cold.trim()}` : ""}.`]);
    out.push([f.uber > 0 ? `${base.replace(/\.$/, "")}, ${f.uber === f.drives ? "all of them" : word(f.uber)} for Uber.`.replace(/, all of them for Uber\./, ", all for Uber.") : base]);
  }
  if (f.earned > 0) out.push([...pick<Bit[]>(day, 3, [["Earned ", { amt: f.earned }, "."], ["Brought in ", { amt: f.earned }, "."], ["A day worth ", { amt: f.earned }, "."], ["The till says ", { amt: f.earned }, "."], ["Made ", { amt: f.earned }, " for the loan."], ["Added ", { amt: f.earned }, " to the road ahead."]])]);
  if (f.charged != null && f.charged > 0.5) {
    const k = f.charged < 10 ? f.charged.toFixed(1) : Math.round(f.charged).toString();
    out.push([pick(day, 4, [`Drank ${k} kWh${f.chargeEnd != null ? `, up to ${f.chargeEnd}%` : ""}.`, `Plugged in for ${k} kWh${f.chargeEnd != null ? ` and reached ${f.chargeEnd}%` : ""}.`, `A top-up of ${k} kWh${f.chargeEnd != null ? ` to ${f.chargeEnd}%` : ""}.`, `Charged ${k} kWh${f.chargeEnd != null ? `, ending at ${f.chargeEnd}%` : ""}.`, `Took on ${k} kWh${f.chargeEnd != null ? ` (${f.chargeEnd}%)` : ""}.`, `Sipped ${k} kWh from the wall${f.chargeEnd != null ? `, now ${f.chargeEnd}%` : ""}.`])]);
  } else if (f.endPct != null) {
    out.push([pick(day, 5, [`Went to bed at ${f.endPct}%.`, `Parked for the night at ${f.endPct}%.`, `Ended the day on ${f.endPct}%.`, `Settled down with ${f.endPct}% left.`, `Pulled up for the night at ${f.endPct}%.`, `Signed off at ${f.endPct}%.`])]);
  }
  return out.length ? out.slice(0, 4) : null;
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The Sunday letter: the week's km, earnings, best day and a comparison with last week. Real numbers, template words. */
export async function sundayLetter(): Promise<{ lines: StoryLine[]; coverDay: string } | null> {
  const now = today();
  if (new Date(`${now}T12:00:00Z`).getUTCDay() !== 0) return null;
  const from = addDays(now, -6);
  const [all, entries, settings] = await Promise.all([getAllDrives(), getEarningRows(), getSettings()]);
  const inWeek = (a: string, b: string) => all.filter((d) => { const x = localDay(d.start); return x >= a && x <= b; });
  const wk = inWeek(from, now);
  if (!wk.length) return null;
  const prev = inWeek(addDays(from, -7), addDays(from, -1));
  const km = wk.reduce((s, d) => s + d.km, 0);
  const pkm = prev.reduce((s, d) => s + d.km, 0);
  const byDay = new Map<string, number>();
  for (const d of wk) byDay.set(localDay(d.start), (byDay.get(localDay(d.start)) ?? 0) + d.km);
  const best = [...byDay].sort((a, b) => b[1] - a[1])[0];
  const bestName = new Date(`${best[0]}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", timeZone: "UTC" });
  const earned = weeklyEarnings(entries);
  const goal = sNum(settings, "uber_weekly_goal");
  const lines: StoryLine[] = [["Dear driver,"], [`This week we covered ${Math.round(km)} km in ${wk.length} ${wk.length === 1 ? "drive" : "drives"}. Our longest day was ${bestName}, ${Math.round(best[1])} km.`]];
  if (pkm > 0) lines.push([`That is ${Math.abs(Math.round(km - pkm))} km ${km >= pkm ? "more" : "less"} than last week.`]);
  if (earned > 0) lines.push(["Earnings came to ", { amt: earned }, goal && goal > 0 ? ` against a goal of ` : ".", ...(goal && goal > 0 ? [{ amt: goal } as Bit, "."] : [])]);
  lines.push([goal && goal > 0 && earned < goal ? "Next week: a couple of evenings would close the gap to the goal." : "Next week: just keep an eye on the tire pressures as the cold deepens."]);
  lines.push(["Yours, the Model 3"]);
  return { lines, coverDay: best[0] };
}

/** On the delivery date each year: the year's totals. */
export async function birthday(): Promise<StoryLine[] | null> {
  const settings = await getSettings();
  const delivery = sStr(settings, "delivery_date", "2030-01-01");
  const now = today();
  if (delivery.slice(5) !== now.slice(5) || delivery.slice(0, 4) >= now.slice(0, 4)) return null;
  const years = Number(now.slice(0, 4)) - Number(delivery.slice(0, 4));
  const from = addDays(now, -365);
  const [all, charges, money] = await Promise.all([getAllDrives(), getCharges().catch(() => []), getHomeMoney().catch(() => null)]);
  const ds = all.filter((d) => localDay(d.start) > from);
  const kwh = charges.filter((c) => c.day > from).reduce((s, c) => s + c.added, 0);
  const lines: StoryLine[] = [[`Happy birthday to the Model 3: ${word(years)} ${years === 1 ? "year" : "years"} together.`], [`This past year: ${Math.round(ds.reduce((s, d) => s + d.km, 0)).toLocaleString("en-CA")} km in ${ds.length} drives, ${Math.round(kwh)} kWh charged.`]];
  if (money && money.contributions.gasSaved > 0) lines.push(["Gas saved against the comparison car so far: ", { amt: money.contributions.gasSaved }, "."]);
  return lines;
}

/** What Home shows: yesterday's entry until late afternoon, today's after, plus the letter and the birthday when due. */
export async function getStory(forDay?: string) {
  const now = today();
  const hour = Number(new Date().toLocaleString("en-CA", { hour: "numeric", hour12: false, timeZone: "UTC" })) % 24;
  const day = forDay && /^\d{4}-\d{2}-\d{2}$/.test(forDay) && forDay <= now ? forDay : hour >= 18 ? now : addDays(now, -1);
  const [diary, letter, bday] = await Promise.all([diaryFor(day).catch(() => null), sundayLetter().catch(() => null), birthday().catch(() => null)]);
  return { day, diary, letter, bday };
}
export type Story = Awaited<ReturnType<typeof getStory>>;
