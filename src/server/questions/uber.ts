import "server-only";

import { getAllDrives, localDay } from "../drive-data";
import type { DriveItem } from "../drives";
import { getEarnings, getSettings, sNum, sStr } from "../journal-data";
import { getHomeMoney } from "../money";
import { countUntagged } from "../sessions";
import { addDays, daysBetween, dayName, dollars, drivesHref, inDays, km1, notRecorded, num } from "./ctx";
import type { Ctx, Question, Range } from "./types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Uber money per day. A payment that covers several days is spread evenly over them, as the Earnings page does. */
async function earnedByDay(): Promise<Map<string, number>> {
  const rows = await getEarnings();
  const out = new Map<string, number>();
  for (const e of rows) {
    const n = daysBetween(e.start, e.end) + 1;
    for (let i = 0; i < n; i++) {
      const d = addDays(e.start, i);
      out.set(d, (out.get(d) ?? 0) + (e.amount + e.tips) / n);
    }
  }
  return out;
}

async function earnedIn(r: Range) {
  const m = await earnedByDay();
  let total = 0;
  let days = 0;
  for (const [d, v] of m) {
    if (!inDays(d, r)) continue;
    total += v;
    days++;
  }
  return { total, days, m };
}

async function drivesIn(r: Range): Promise<DriveItem[]> {
  return (await getAllDrives()).filter((d) => inDays(localDay(d.start), r));
}
const byTag = (d: DriveItem[], tag: string) => d.filter((x) => x.tag === tag);
const sumKm = (d: DriveItem[]) => d.reduce((s, x) => s + x.km, 0);

const noEarn = (c: Ctx): { ok: true; headline: string; lines: string[]; href: string } => ({ ok: true, headline: `No Uber earnings entered ${c.range.phrase}.`, lines: ["Earnings come from the payments entered on the Earnings page."], href: "/trips/earnings" });

export const UBER: Question[] = [
  {
    id: "ub-earned",
    category: "uber",
    text: "How much did I earn on Uber {period}?",
    keywords: "income money made pay tips",
    blank: "period",
    async answer(c) {
      const { total, days } = await earnedIn(c.range);
      if (days === 0) return noEarn(c);
      return {
        ok: true,
        headline: `${dollars(total)} earned on Uber ${c.range.phrase}`,
        lines: [`Across ${days} ${days === 1 ? "day" : "days"} with earnings`, "Includes tips. A payment that covers several days counts for the days inside the dates."],
        math: [{ label: "Payments entered, share inside the dates", value: dollars(total) }, { label: "Days with earnings", value: String(days) }],
        href: "/trips/earnings",
      };
    },
  },
  {
    id: "ub-km",
    category: "uber",
    text: "How many km did I drive for Uber {period}?",
    keywords: "distance kilometres rides tagged",
    blank: "period",
    async answer(c) {
      const d = byTag(await drivesIn(c.range), "uber");
      if (!d.length) return { ok: true, headline: `No drives tagged Uber ${c.range.phrase}.`, lines: ["Drives count once they are tagged Uber on the Drives page."], href: "/trips" };
      return {
        ok: true,
        headline: `${km1(sumKm(d))} for Uber ${c.range.phrase}`,
        lines: [`${d.length} ${d.length === 1 ? "drive" : "drives"} tagged Uber`],
        math: [{ label: "Drives tagged Uber", value: String(d.length) }, { op: "=", label: "Their distances added up", value: km1(sumKm(d)) }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "ub-perkm",
    category: "uber",
    text: "How much did I earn per km on Uber {period}?",
    keywords: "rate dollars per kilometre",
    blank: "period",
    async answer(c) {
      const [{ total, days }, d] = await Promise.all([earnedIn(c.range), drivesIn(c.range)]);
      const km = sumKm(byTag(d, "uber"));
      if (days === 0 || km < 1) return { ok: true, headline: "Not enough to work this out.", lines: [days === 0 ? "No Uber earnings entered in that period." : "No Uber-tagged km in that period."], href: "/trips/earnings" };
      return {
        ok: true,
        headline: `${dollars(total / km)} per km ${c.range.phrase}`,
        lines: [`${dollars(total)} over ${km1(km)} of Uber driving`],
        math: [{ label: "Uber earnings", value: dollars(total) }, { op: "÷", label: "Km driven for Uber", value: km1(km) }, { op: "=", label: "Per km", value: dollars(total / km) }],
        href: "/trips/earnings",
      };
    },
  },
  {
    id: "ub-perhour",
    category: "uber",
    text: "How much did I earn per hour on Uber {period}?",
    keywords: "hourly wage rate dollars per hour",
    blank: "period",
    async answer(c) {
      const [{ total, days }, d] = await Promise.all([earnedIn(c.range), drivesIn(c.range)]);
      const h = byTag(d, "uber").reduce((s, x) => s + x.minutes, 0) / 60;
      if (days === 0 || h < 0.1) return { ok: true, headline: "Not enough to work this out.", lines: [days === 0 ? "No Uber earnings entered in that period." : "No Uber-tagged driving time in that period."], href: "/trips/earnings" };
      return {
        ok: true,
        headline: `${dollars(total / h)} per hour ${c.range.phrase}`,
        lines: [`${dollars(total)} over ${num(h, 1)} hours`, "Hours are the time spent driving Uber-tagged drives. Waiting between rides is not counted, so the real hourly figure is lower."],
        math: [{ label: "Uber earnings", value: dollars(total) }, { op: "÷", label: "Hours driving Uber-tagged drives", value: `${num(h, 2)} h` }, { op: "=", label: "Per hour", value: dollars(total / h) }],
        href: "/trips/earnings",
      };
    },
  },
  {
    id: "ub-bestday",
    category: "uber",
    text: "What was my best Uber day {period}?",
    keywords: "highest earning day top",
    blank: "period",
    async answer(c) {
      const { m } = await earnedIn(c.range);
      const days = [...m].filter(([d]) => inDays(d, c.range)).sort((a, b) => b[1] - a[1]);
      if (!days.length) return noEarn(c);
      const [day, v] = days[0];
      const km = sumKm(byTag((await getAllDrives()).filter((x) => localDay(x.start) === day), "uber"));
      return {
        ok: true,
        headline: `${dayName(day)}: ${dollars(v)}`,
        mapHref: `/?view=map&day=${day}`,
        lines: [km > 0 ? `${km1(km)} driven for Uber that day` : "No Uber-tagged drives that day", ...days.slice(1, 3).map(([d, x]) => `Next: ${d}, ${dollars(x)}`)],
        math: [{ label: "Days with earnings", value: String(days.length) }, { op: "=", label: "Highest day", value: dollars(v) }],
        href: "/trips/earnings",
      };
    },
  },
  {
    id: "ub-weekday",
    category: "uber",
    text: "Which weekday earns the most on Uber?",
    keywords: "best day of the week monday friday saturday",
    async answer() {
      const m = await earnedByDay();
      const sum = Array<number>(7).fill(0);
      const n = Array<number>(7).fill(0);
      for (const [d, v] of m) {
        const w = new Date(`${d}T12:00:00Z`).getUTCDay();
        sum[w] += v;
        n[w] += 1;
      }
      const used = [0, 1, 2, 3, 4, 5, 6].filter((w) => n[w] > 0);
      if (!used.length) return { ok: true, headline: "No Uber earnings entered yet.", lines: [], href: "/trips/earnings" };
      const avg = (w: number) => sum[w] / n[w];
      const order = [...used].sort((a, b) => avg(b) - avg(a));
      return {
        ok: true,
        headline: `${WEEKDAYS[order[0]]}: ${dollars(avg(order[0]))} on an average day`,
        lines: order.slice(1, 4).map((w) => `${WEEKDAYS[w]}: ${dollars(avg(w))} a day`),
        math: [...order.map((w) => ({ label: WEEKDAYS[w], value: dollars(avg(w)), note: `${dollars(sum[w])} over ${n[w]} ${n[w] === 1 ? "day" : "days"}` })), { op: "=" as const, label: "Ranked by", value: "earnings per day worked", note: "a weekday you worked more often does not win just for that" }],
        href: "/trips/earnings",
      };
    },
  },
  {
    id: "ub-share",
    category: "uber",
    text: "What share of my km was for Uber {period}?",
    keywords: "percent proportion portion business",
    blank: "period",
    async answer(c) {
      const d = await drivesIn(c.range);
      const all = sumKm(d);
      if (all < 1) return { ok: true, headline: `No drives ${c.range.phrase}.`, lines: [], href: "/drives" };
      const u = sumKm(byTag(d, "uber"));
      return {
        ok: true,
        headline: `${num((u / all) * 100)}% of km were for Uber ${c.range.phrase}`,
        lines: [`${km1(u)} of ${km1(all)}`],
        math: [{ label: "Km tagged Uber", value: km1(u) }, { op: "÷", label: "All km", value: km1(all) }, { op: "=", label: "Share", value: `${num((u / all) * 100, 1)}%` }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "ub-untagged",
    category: "uber",
    text: "How many sessions still need a tag?",
    keywords: "untagged missing label to do",
    async answer() {
      const s = await getSettings();
      const since = sStr(s, "uber_start_date", "2030-01-01");
      const n = await countUntagged(since);
      return {
        ok: true,
        headline: n === 0 ? "Every session is tagged." : `${n} ${n === 1 ? "session needs" : "sessions need"} a tag`,
        lines: [`Counted since Uber started on ${since}. A session is a run of drives with less than an hour parked between them.`, "Sessions from the last 2 hours are left out, in case you are still driving."],
        math: [{ label: "Sessions since Uber started with an untagged drive", value: String(n), note: "ended more than 2 hours ago" }],
        href: "/trips",
      };
    },
  },
  {
    id: "ub-family",
    category: "uber",
    text: "How many km were family trips {period}?",
    keywords: "kids school household",
    blank: "period",
    async answer(c) {
      const d = byTag(await drivesIn(c.range), "family");
      if (!d.length) return { ok: true, headline: `No drives tagged family ${c.range.phrase}.`, lines: [], href: "/trips" };
      return { ok: true, headline: `${km1(sumKm(d))} on family trips ${c.range.phrase}`, lines: [`${d.length} ${d.length === 1 ? "drive" : "drives"} tagged family`], math: [{ label: "Drives tagged family", value: String(d.length) }, { op: "=", label: "Distance", value: km1(sumKm(d)) }], href: drivesHref(c.range) };
    },
  },
  {
    id: "ub-personal",
    category: "uber",
    text: "How many km were personal {period}?",
    keywords: "own private non work",
    blank: "period",
    async answer(c) {
      const s = await getSettings();
      const start = sStr(s, "uber_start_date", "2030-01-01");
      const all = await drivesIn(c.range);
      const tagged = byTag(all, "personal");
      // Before Uber started, a drive with no tag counts as personal, as the Drives page does.
      const implied = all.filter((x) => x.tag == null && localDay(x.start) < start);
      const km = sumKm(tagged) + sumKm(implied);
      if (!tagged.length && !implied.length) return { ok: true, headline: `No personal drives ${c.range.phrase}.`, lines: [], href: "/trips" };
      return {
        ok: true,
        headline: `${km1(km)} personal ${c.range.phrase}`,
        lines: [`${tagged.length + implied.length} drives`],
        math: [{ label: "Drives tagged personal", value: km1(sumKm(tagged)) }, { op: "+", label: `Untagged drives before Uber started (${start})`, value: km1(sumKm(implied)), note: "counted as personal" }, { op: "=", label: "Personal km", value: km1(km) }],
        href: drivesHref(c.range),
      };
    },
  },
  {
    id: "ub-jar",
    category: "uber",
    text: "How much Uber money went to the 20% jar {period}?",
    keywords: "savings split set aside fsd reserve",
    blank: "period",
    async answer(c) {
      const [{ total, days }, s] = await Promise.all([earnedIn(c.range), getSettings()]);
      if (days === 0) return noEarn(c);
      const split = (sNum(s, "split_payoff_pct", 60) ?? 60) / 100;
      const jar = total * (1 - split);
      return {
        ok: true,
        headline: `${dollars(jar)} went to the jar ${c.range.phrase}`,
        lines: [`${num((1 - split) * 100)}% of ${dollars(total)} Uber earnings. The other ${num(split * 100)}% counts toward the car.`, "This is what went in. The jar balance on Money also subtracts expenses."],
        math: [{ label: "Uber earnings", value: dollars(total) }, { op: "×", label: "Jar share", value: `${num((1 - split) * 100)}%`, note: "set in Settings, Money" }, { op: "=", label: "Into the jar", value: dollars(jar) }],
        href: "/money",
      };
    },
  },
  {
    id: "ub-net",
    category: "uber",
    text: "What did Uber earn after the energy it used {period}?",
    keywords: "profit net electricity cost after",
    blank: "period",
    async answer(c) {
      const [{ total, days }, d, money] = await Promise.all([earnedIn(c.range), drivesIn(c.range), getHomeMoney().catch(() => null)]);
      if (days === 0) return noEarn(c);
      const rate = money?.basis.elecPerKm;
      if (rate == null) return notRecorded("The cost of energy per km could not be worked out yet.", "/money");
      const km = sumKm(byTag(d, "uber"));
      const energy = km * rate;
      return {
        ok: true,
        headline: `${dollars(total - energy)} after energy ${c.range.phrase}`,
        lines: [`${dollars(total)} earned, ${dollars(energy)} of electricity for ${km1(km)}`, "Electricity only. Insurance, tires and the loan are not taken off."],
        math: [{ label: "Uber earnings", value: dollars(total) }, { op: "−", label: "Km for Uber × electricity per km", value: dollars(energy), note: `${km1(km)} × ${dollars(rate)}` }, { op: "=", label: "After energy", value: dollars(total - energy) }],
        href: "/trips/earnings",
      };
    },
  },
];
