/**
 * Plain-words dates (work order 8, item 130): turns phrases such as "yesterday", "3 days ago", "last friday", "2 weeks ago", "last month", "november 12" or "nov 12 2026"
 * into a YYYY-MM-DD day (Demo region's calendar day is passed in as `today`). Returns null when the words are not a date, so the command bar can ignore them.
 * Pure and self-contained. The default upper bound is today for historical surfaces.
 */
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export const monthIndex = (words: string) => MONTHS.findIndex((name) => words.length >= 3 && name.startsWith(words));
const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

const parseDay = (d: string) => new Date(`${d}T12:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const shift = (day: string, n: number) => fmt(new Date(parseDay(day).getTime() + n * 86_400_000));
const shiftMonth = (day: string, months: number) => {
  const date = parseDay(day);
  const originalDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(originalDay, last.getUTCDate()));
  return fmt(date);
};

export function parsePlainDate(input: string, today: string, { min, max = today }: { min?: string; max?: string } = {}): string | null {
  const t = input.toLowerCase().replace(/[,.]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const result = (d: string | null) => (d && d <= max && (!min || d >= min) && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  if (t === "today") return result(today);
  if (t === "tomorrow") return result(shift(today, 1));
  if (t === "yesterday") return result(shift(today, -1));
  if (t === "day before yesterday") return result(shift(today, -2));

  // "3 days ago", "two weeks ago", "a month ago", "a year ago"
  let m = t.match(/^(in )?(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (day|week|month|year)s?( ago)?$/);
  if (m && Boolean(m[1]) !== Boolean(m[4])) {
    const n = /^\d+$/.test(m[2]) ? Number(m[2]) : NUMBER_WORDS[m[2]];
    if (!Number.isSafeInteger(n) || n > 10_000) return null;
    const delta = m[1] ? n : -n;
    if (m[3] === "day") return result(shift(today, delta));
    if (m[3] === "week") return result(shift(today, 7 * delta));
    return result(shiftMonth(today, m[3] === "month" ? delta : 12 * delta));
  }
  if (t === "last week") return result(shift(today, -7));
  if (t === "last month") return result(shiftMonth(today, -1));

  // "friday", "last friday", "on friday": the most recent such weekday strictly before today
  m = t.match(/^(?:on |last |this past )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
  if (m) {
    const want = DAYS.indexOf(m[1]);
    const have = parseDay(today).getUTCDay();
    const back = ((have - want + 7) % 7) || 7;
    return result(shift(today, -back));
  }

  // "november 12", "nov 12 2026", "12 november", "12 nov 2026"
  const withYear = (mi: number, day: number, year?: number) => {
    if (mi < 0 || day < 1 || day > 31) return null;
    const monthDay = `${String(mi + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    let y = year ?? Number(today.slice(0, 4));
    if (year == null && max === today && monthDay > today.slice(5)) y -= 1;
    if (year == null && max > today && min && `${y}-${monthDay}` < min) y += 1;
    const d = new Date(Date.UTC(y, mi, day, 12));
    return d.getUTCMonth() === mi ? fmt(d) : null;
  };
  m = t.match(/^([a-z]{3,9}) (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/);
  if (m && monthIndex(m[1]) >= 0) return result(withYear(monthIndex(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined));
  m = t.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9})(?: (\d{4}))?$/);
  if (m && monthIndex(m[2]) >= 0) return result(withYear(monthIndex(m[2]), Number(m[1]), m[3] ? Number(m[3]) : undefined));

  // an exact YYYY-MM-DD
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return result(fmt(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))) === t ? t : null);
  return null;
}
