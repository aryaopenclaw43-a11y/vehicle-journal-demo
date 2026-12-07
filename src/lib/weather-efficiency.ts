type WeatherDrive = { km: number; temp: number | null; whKm: number | null };
type WeatherFit = { slope: number; intercept: number; samples: number };

export function fitWeatherEfficiency(drives: WeatherDrive[]): WeatherFit | null {
  const rows = drives.flatMap(({ km, temp, whKm }) =>
    km >= 3 && temp != null && whKm != null && whKm > 0 ? [{ temp, whKm }] : [],
  );
  if (rows.length < 20) return null;
  const mx = rows.reduce((sum, row) => sum + row.temp, 0) / rows.length;
  const my = rows.reduce((sum, row) => sum + row.whKm, 0) / rows.length;
  const xx = rows.reduce((sum, row) => sum + (row.temp - mx) ** 2, 0);
  const xy = rows.reduce((sum, row) => sum + (row.temp - mx) * (row.whKm - my), 0);
  const slope = xx > 0 ? xy / xx : 0;
  return { slope, intercept: my - slope * mx, samples: rows.length };
}

export function weatherIndex(model: WeatherFit, { km, temp, whKm }: WeatherDrive): number | null {
  if (km < 3 || temp == null || whKm == null || whKm <= 0) return null;
  const expected = model.intercept + model.slope * temp;
  return expected > 20 ? 100 * whKm / expected : null;
}
