import type { Answer, AnswerMath } from "../ask";
import { TZ } from "../journal-data";

export const total = <T>(rows: T[], get: (row: T) => number) => rows.reduce((sum, row) => sum + get(row), 0);

export function answer(headline: string, href: string, math: AnswerMath[], lines: string[] = []): Answer {
  return { ok: true, headline, href, math, lines };
}

export function empty(headline: string, href: string): Answer {
  return { ok: true, headline, href, lines: [] };
}

export const when = (date: Date | string) =>
  new Date(date).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: TZ });

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
}
