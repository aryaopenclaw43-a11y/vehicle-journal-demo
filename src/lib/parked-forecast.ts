export type ParkedSample = { hours: number; lostPct: number; temp: number | null };

export function parkedForecast(samples: ParkedSample[], temperature: number | null) {
  const valid = samples.filter(({ hours, lostPct, temp }) =>
    Number.isFinite(hours) && hours > 0 && Number.isFinite(lostPct) && lostPct >= 0 &&
    (temperature == null || (temp != null && Math.abs(temperature - temp) <= 5)),
  );
  const hours = valid.reduce((sum, sample) => sum + sample.hours, 0);
  if (valid.length < 5 || hours < 48) return { count: valid.length, hours, rates: null };
  const daily = valid.map((sample) => ({ rate: sample.lostPct * 24 / sample.hours, hours: sample.hours })).sort((a, b) => a.rate - b.rate);
  const mean = valid.reduce((sum, sample) => sum + sample.lostPct, 0) * 24 / hours;
  const percentile = (fraction: number) => {
    let elapsed = 0;
    for (const reading of daily) {
      elapsed += reading.hours;
      if (elapsed >= hours * fraction) return reading.rate;
    }
    return daily[daily.length - 1].rate;
  };
  return { count: valid.length, hours, rates: { mean, low: Math.min(mean, percentile(0.1)), high: Math.max(mean, percentile(0.9)) } };
}
