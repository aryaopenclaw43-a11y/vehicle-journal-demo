import "server-only";

import { getDrives } from "./drives";
import { chargeCost, getCharges, getCostBook, getEarnings, getExpenses, getPrices, today } from "./journal-data";

// U1: answers plain questions such as "how much did I spend charging in October". No AI service and no outside calls.
// The text is only ever matched against a small fixed set of patterns. It never becomes SQL: the patterns pick one of a
// few existing server functions and a date range, and nothing else is taken from the typed words except a place name,
// which is compared in memory with place names that already exist.

/** One line of "Show the math". Plain strings, so it can cross from the server to the browser. */
export type AnswerMath = { op?: "+" | "−" | "×" | "÷" | "="; label: string; value: string; note?: string };

export type Answer =
  | { ok: true; headline: string; lines: string[]; href?: string; mapHref?:string; math?: AnswerMath[]; /** The data is not kept, so no number is shown. */ notRecorded?: boolean }
  | { ok: false; examples: string[] };

export const EXAMPLES = ["How much did I spend charging in October?", "How many km did I drive last week?", "What did I earn on Uber this month?"];

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const lastOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

type Range = { from: string; to: string; label: string };

function monthIndex(word: string): number {
  const w = word.toLowerCase().replace(/\.$/, "");
  const i = MONTHS.indexOf(w);
  return i >= 0 ? i : w.length >= 3 ? SHORT.indexOf(w.slice(0, 3)) : -1;
}

/** One date: 2026-10-01, "Oct 1", "October 1 2025". A date in the future with no year means last year. */
function parseDate(text: string, now: string): string | null {
  const t = text.trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (m) return t;
  m = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/.exec(t);
  if (m) {
    const mi = monthIndex(m[1]);
    if (mi < 0) return null;
    const d = Number(m[2]);
    let y = m[3] ? Number(m[3]) : Number(now.slice(0, 4));
    if (!m[3] && iso(y, mi + 1, d) > now) y -= 1;
    return d >= 1 && d <= lastOfMonth(y, mi + 1) ? iso(y, mi + 1, d) : null;
  }
  return null;
}

function parseRange(q: string, now: string): Range | null {
  const y = Number(now.slice(0, 4));
  const mo = Number(now.slice(5, 7));
  const dow = (new Date(`${now}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const between = /\b(?:between|from)\s+(.+?)\s+(?:and|to|until|through)\s+([a-z0-9 ,.-]+?)(?:\?|$)/.exec(q);
  if (between) {
    const a = parseDate(between[1], now);
    const b = parseDate(between[2], now);
    if (a && b) return a <= b ? { from: a, to: b, label: `between ${a} and ${b}` } : { from: b, to: a, label: `between ${b} and ${a}` };
  }
  if (/\btoday\b/.test(q)) return { from: now, to: now, label: "today" };
  if (/\byesterday\b/.test(q)) return { from: addDays(now, -1), to: addDays(now, -1), label: "yesterday" };
  if (/\bthis week\b/.test(q)) return { from: addDays(now, -dow), to: now, label: "this week" };
  if (/\blast week\b/.test(q)) return { from: addDays(now, -dow - 7), to: addDays(now, -dow - 1), label: "last week" };
  if (/\bthis month\b/.test(q)) return { from: iso(y, mo, 1), to: now, label: "this month" };
  if (/\blast month\b/.test(q)) {
    const py = mo === 1 ? y - 1 : y;
    const pm = mo === 1 ? 12 : mo - 1;
    return { from: iso(py, pm, 1), to: iso(py, pm, lastOfMonth(py, pm)), label: "last month" };
  }
  if (/\bthis year\b/.test(q)) return { from: iso(y, 1, 1), to: now, label: "this year" };
  if (/\blast year\b/.test(q)) return { from: iso(y - 1, 1, 1), to: iso(y - 1, 12, 31), label: "last year" };
  const named = new RegExp(`\\b(${MONTHS.join("|")}|${SHORT.join("|")})\\.?(?:\\s+(\\d{4}))?\\b`).exec(q);
  if (named) {
    const mi = monthIndex(named[1]);
    if (mi >= 0) {
      let yy = named[2] ? Number(named[2]) : y;
      if (!named[2] && mi + 1 > mo) yy -= 1;
      return { from: iso(yy, mi + 1, 1), to: iso(yy, mi + 1, lastOfMonth(yy, mi + 1)), label: `in ${MONTHS[mi][0].toUpperCase()}${MONTHS[mi].slice(1)} ${yy}` };
    }
  }
  const year = /\b(?:in|during|for)\s+(20\d{2})\b/.exec(q);
  if (year) return { from: iso(Number(year[1]), 1, 1), to: iso(Number(year[1]), 12, 31), label: `in ${year[1]}` };
  return null;
}

const inRange = (day: string, r: Range) => day >= r.from && day <= r.to;
const dollars = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (n: number, d = 0) => n.toLocaleString("en-CA", { minimumFractionDigits: d, maximumFractionDigits: d });

export async function answerQuestion(text: string): Promise<Answer> {
  const q = text.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 200);
  const now = today();
  const range = parseRange(q, now);

  const wantsKwh = /\b(kwh|kilowatt|energy|electricity)\b/.test(q);
  const wantsKmWords = /\b(km|kms|kilometre|kilometres|kilometer|kilometers|distance|drove|driven|drive|drives)\b/.test(q);
  const wantsEarn = /\b(earn|earned|earnings|income|make|made|uber)\b/.test(q) && !/\b(spend|spent|cost|paid|pay)\b/.test(q) && !wantsKmWords;
  const wantsKm = /\b(km|kms|kilometre|kilometres|kilometer|kilometers|distance|drove|driven|drive|drives|far)\b/.test(q);
  const wantsSpend = /\b(spend|spent|cost|costs|paid|pay|expense|expenses|charging cost)\b/.test(q);
  const metric = wantsKwh ? "kwh" : wantsEarn ? "earn" : wantsSpend ? "spend" : wantsKm ? "km" : null;
  if (!metric || !range) return { ok: false, examples: EXAMPLES };

  const tag = /\buber\b/.test(q) && metric === "km" ? "uber" : /\bfamily\b/.test(q) ? "family" : /\bpersonal\b/.test(q) ? "personal" : null;
  const placeMatch = /\b(?:at|near|in)\s+(?!(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|20\d{2}|this|last|today|yesterday)\b)([a-z][a-z0-9' -]{1,40}?)(?:\s+(?:in|on|during|between|from|last|this)\b|\?|$)/.exec(q);
  const place = placeMatch ? placeMatch[1].trim() : null;

  if (metric === "km") {
    const d = await getDrives(range.from, range.to);
    const rows = d.drives.filter((x) => (!tag || x.tag === tag) && (!place || `${x.from ?? ""} ${x.to ?? ""}`.toLowerCase().includes(place)));
    const km = rows.reduce((s, x) => s + x.km, 0);
    return {
      ok: true,
      headline: `${num(km, km < 100 ? 1 : 0)} km driven ${range.label}${tag ? `, tagged ${tag}` : ""}${place ? `, to or from ${place}` : ""}`,
      lines: [`${rows.length} ${rows.length === 1 ? "drive" : "drives"}`, "Distance of the drives TeslaMate recorded in that period."],
      href: "/drives",
    };
  }

  if (metric === "earn") {
    const rows = await getEarnings();
    let total = 0;
    let tips = 0;
    let used = 0;
    for (const e of rows) {
      const span = Math.round((Date.parse(`${e.end}T12:00:00Z`) - Date.parse(`${e.start}T12:00:00Z`)) / 86_400_000) + 1;
      const a = e.start > range.from ? e.start : range.from;
      const b = e.end < range.to ? e.end : range.to;
      if (a > b) continue;
      const share = Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000 + 1) / span;
      total += (e.amount + e.tips) * share;
      tips += e.tips * share;
      used++;
    }
    return {
      ok: true,
      headline: `${dollars(total)} earned on Uber ${range.label}`,
      lines: [`${used} ${used === 1 ? "payment period" : "payment periods"} overlap, with ${dollars(tips)} of tips.`, "A period that is only partly inside the dates counts for the days that fall inside."],
      href: "/trips/earnings",
    };
  }

  // Spend and kWh both start from the charging sessions.
  const [charges, prices, book] = await Promise.all([getCharges(), getPrices(), getCostBook()]);
  const rows = charges.filter((c) => inRange(c.day, range) && (!place || (c.place ?? "").toLowerCase().includes(place)) && (!/\bhome\b/.test(q) || c.atHome));
  if (metric === "kwh") {
    const kwh = rows.reduce((s, c) => s + c.used, 0);
    return { ok: true, headline: `${num(kwh, 1)} kWh taken from the wall ${range.label}`, lines: [`${rows.length} charging ${rows.length === 1 ? "session" : "sessions"}`, `${num(rows.reduce((s, c) => s + c.added, 0), 1)} kWh reached the battery.`], href: "/charging" };
  }
  const charging = rows.reduce((s, c) => s + chargeCost(c, prices, book).cost, 0);
  const wantsExpenses = /\bexpense|expenses\b/.test(q);
  const spendOnly = /\b(charging|charge|charged|electricity)\b/.test(q);
  const expenses = wantsExpenses || !spendOnly ? (await getExpenses()).filter((e) => inRange(e.day, range)).reduce((s, e) => s + e.amount, 0) : 0;
  const lines = [`${rows.length} charging ${rows.length === 1 ? "session" : "sessions"} cost ${dollars(charging)}`];
  if (wantsExpenses || !spendOnly) lines.push(`Expenses you entered: ${dollars(expenses)}`);
  return { ok: true, headline: `${dollars(wantsExpenses && !spendOnly ? expenses : spendOnly ? charging : charging + expenses)} ${spendOnly ? "spent charging" : wantsExpenses ? "in expenses" : "spent"} ${range.label}`, lines, href: spendOnly ? "/charging" : "/money/entries" };
}
