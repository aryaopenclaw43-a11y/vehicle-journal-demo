// Next bill forecast: this month's home kWh so far, plus the days left at the owner's own pattern for each weekday.
// Pure maths. An estimate with a range; replaced by the real bill when the month closes. Work order 6, C1.

const day = (s: string) => Date.parse(`${s}T12:00:00Z`);
const dow = (s: string) => new Date(day(s)).getUTCDay();
const addDays = (s: string, n: number) => new Date(day(s) + n * 86_400_000).toISOString().slice(0, 10);

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export const MIN_DAYS = 28;

/**
 * `history` is home kWh by day (YYYY-MM-DD) for days with any charging data; days not in it count as zero only inside the
 * window the history covers. Returns null with under 28 days of history or when the month is over.
 */
export function billForecast(history: Map<string, number>, today: string, monthEnd: string, soFarKwh: number) {
  const days = [...history.keys()].sort();
  if (!days.length) return null;
  const first = days[0];
  const span = (day(today) - day(first)) / 86_400_000;
  if (span < MIN_DAYS || today >= monthEnd) return null;
  const from = addDays(today, -56) > first ? addDays(today, -56) : first;
  const byDow: number[][] = Array.from({ length: 7 }, () => []);
  for (let d = from; d <= today; d = addDays(d, 1)) byDow[dow(d)].push(history.get(d) ?? 0);
  const q = (p: number) => byDow.map((v) => quantile([...v].sort((a, b) => a - b), p));
  const mean = byDow.map((v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0));
  const left: string[] = [];
  for (let d = addDays(today, 1); d <= monthEnd; d = addDays(d, 1)) left.push(d);
  const sum = (per: number[]) => left.reduce((s, d) => s + per[dow(d)], 0);
  const lo = q(0.25);
  const hi = q(0.75);
  return {
    daysLeft: left.length,
    basisDays: Math.round((day(today) - day(from)) / 86_400_000) + 1,
    kwh: soFarKwh + sum(mean),
    kwhLow: soFarKwh + sum(lo),
    kwhHigh: soFarKwh + Math.max(sum(hi), sum(mean)),
  };
}
