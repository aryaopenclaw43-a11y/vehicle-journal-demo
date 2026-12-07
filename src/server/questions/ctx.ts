import "server-only";

import type { Answer } from "../ask";
import { today } from "../journal-data";
import type { Ctx, LibraryArgs, Range, TagKey } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
const lastOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const num = (n: number, d = 0) => n.toLocaleString("en-CA", { minimumFractionDigits: d, maximumFractionDigits: d });
export const dollars = (n: number) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const km1 = (n: number) => `${num(n, n < 100 ? 1 : 0)} km`;
export const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const PERIOD_FIXED = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "this_week", label: "This week" },
  { value: "last_week", label: "Last week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "this_year", label: "This year" },
  { value: "last_year", label: "Last year" },
  { value: "all", label: "All time" },
] as const;

/** Period choices, then the last 12 months by name ("a named month"). */
export function periodOptions(now = today()): { value: string; label: string; group?: string }[] {
  const out: { value: string; label: string; group?: string }[] = PERIOD_FIXED.map((p) => ({ value: p.value, label: p.label }));
  let y = Number(now.slice(0, 4));
  let m = Number(now.slice(5, 7));
  for (let i = 0; i < 12; i++) {
    out.push({ value: `m:${y}-${pad(m)}`, label: `${MONTH_NAMES[m - 1]} ${y}`, group: "A named month" });
    m -= 1;
    if (m === 0) {
    m = 12;
    y -= 1;
  }
  }
  return out;
}

function span(from: string, to: string, label: string, phrase: string, all = false): Range {
  return { from, to, label, phrase, all, prev: null };
}

/** The equal-length stretch just before a range, for "compare with the period before". */
function withPrev(r: Range): Range {
  if (r.all) return r;
  const len = daysBetween(r.from, r.to) + 1;
  const to = addDays(r.from, -1);
  const from = addDays(to, -(len - 1));
  return { ...r, prev: { from, to, label: `${from} to ${to}`, phrase: `${from} to ${to}`, all: false, prev: null } };
}

/** Turns a chosen period into dates. Anything unknown falls back to the default, so a wrong value can never matter. */
export function resolveRange(period: string | undefined, fallback = "this_month", now = today()): Range {
  const y = Number(now.slice(0, 4));
  const mo = Number(now.slice(5, 7));
  const dow = (new Date(`${now}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const p = periodOptions(now).some((option) => option.value === period) ? period! : fallback;
  let r: Range;
  const named = /^m:(\d{4})-(\d{2})$/.exec(p);
  if (named && Number(named[2]) >= 1 && Number(named[2]) <= 12) {
    const yy = Number(named[1]);
    const mm = Number(named[2]);
    const label = `${MONTH_NAMES[mm - 1]} ${yy}`;
    r = span(iso(yy, mm, 1), iso(yy, mm, lastOfMonth(yy, mm)) > now ? now : iso(yy, mm, lastOfMonth(yy, mm)), label, `in ${label}`);
  } else if (p === "today") r = span(now, now, "today", "today");
  else if (p === "yesterday") r = span(addDays(now, -1), addDays(now, -1), "yesterday", "yesterday");
  else if (p === "this_week") r = span(addDays(now, -dow), now, "this week", "this week");
  else if (p === "last_week") r = span(addDays(now, -dow - 7), addDays(now, -dow - 1), "last week", "last week");
  else if (p === "last_month") {
    const py = mo === 1 ? y - 1 : y;
    const pm = mo === 1 ? 12 : mo - 1;
    r = span(iso(py, pm, 1), iso(py, pm, lastOfMonth(py, pm)), "last month", "last month");
  } else if (p === "this_year") r = span(iso(y, 1, 1), now, "this year", "this year");
  else if (p === "last_year") r = span(iso(y - 1, 1, 1), iso(y - 1, 12, 31), "last year", "last year");
  else if (p === "all") r = span("2000-01-01", now, "all time", "overall", true);
  else r = span(iso(y, mo, 1), now, "this month", "this month");
  return withPrev(r);
}

const TAGS: TagKey[] = ["uber", "family", "personal", "none"];

/** Validates the blanks of one question. `places` are the names that already exist. */
export function buildCtx(args: LibraryArgs, defaultPeriod: string, places: string[]): Ctx {
  const place = args.place && places.includes(args.place) ? args.place : null;
  const tag = TAGS.includes(args.tag as TagKey) ? (args.tag as TagKey) : "uber";
  return { range: resolveRange(args.period, defaultPeriod), place, tag, now: today() };
}

export const inDays = (day: string, r: Range) => day >= r.from && day <= r.to;

/** The plain answer for a number TeslaMate does not keep. No figure is shown. */
export function notRecorded(why: string, href?: string): Answer {
  return { ok: true, headline: "TeslaMate does not record this.", lines: [why], notRecorded: true, href };
}

/** A link to the Drives page for a date range. */
export const drivesHref = (r: { from: string; to: string }) => `/drives?p=custom&from=${r.from}&to=${r.to}`;
