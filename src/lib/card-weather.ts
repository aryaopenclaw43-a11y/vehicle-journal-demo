export function cardWeather({ snowOn, snowForecast, brushed, frostOn, liveOutside }: {
  snowOn: boolean; snowForecast: boolean; brushed: boolean; frostOn: boolean; liveOutside: number | null;
}) {
  return {
    snow: snowOn && snowForecast && !brushed,
    frost: frostOn && liveOutside != null && liveOutside < -20,
  };
}
