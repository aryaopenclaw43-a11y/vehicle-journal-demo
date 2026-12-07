import { monthIndex } from "./plain-dates";

export type HistoricalDate =
  | { kind: "coldest"; month: number; year?: number }
  | { kind: "odometer"; km: number }
  | { kind: "snow" };

export type HistoricalDateResult = { day: string } | { message: string };

export function parseHistoricalDate(input: string): HistoricalDate | null {
  const phrase = input.toLowerCase().replace(/\s+/g, " ").trim().replace(/ ?[.?!]$/, "");
  const coldest = /^(?:the )?coldest day in ([a-z]+)(?: (20\d{2}))?$/.exec(phrase);
  if (coldest) {
    const month = monthIndex(coldest[1]);
    if (month >= 0) return { kind: "coldest", month: month + 1, year: coldest[2] ? Number(coldest[2]) : undefined };
  }
  const odometer = /^(?:the )?day (?:i|we|the car) (?:hit|reached) (\d{1,7}|\d{1,3}(?:,\d{3}){1,2})\s*km$/.exec(phrase);
  if (odometer) {
    const km = Number(odometer[1].replaceAll(",", ""));
    if (km > 0 && km <= 1_000_000) return { kind: "odometer", km };
  }
  if (/^last snowy (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(phrase)) return { kind: "snow" };
  return null;
}
