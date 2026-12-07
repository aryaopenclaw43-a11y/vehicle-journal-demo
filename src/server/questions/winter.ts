import "server-only";

import { read } from "../db";
import { getAllDrives, getColdStartSummary, localDay } from "../drive-data";
import { getSeasonCompare } from "../health-extra";
import { getWeatherStrip } from "../home";
import { TZ } from "../journal-data";
import { carId } from "../live";
import { getWinter } from "../winter";
import { answer, median, when } from "./answers";
import { temperatureRange } from "./battery";
import { inDays, notRecorded, num } from "./ctx";
import type { Question } from "./types";

const href = "/winter";
const wh = (n: number) => `${num(n)} Wh/km`;
const km = (n: number) => `${num(n, 1)} km`;
const c = (n: number) => `${num(n, 1).replace("-", "−")} °C`;
const winter = (id: string, text: string, keywords: string, run: Question["answer"], period = false): Question => ({
  id: "win-" + id,
  category: "winter",
  text,
  keywords,
  blank: period ? "period" : undefined,
  answer: run,
});

async function energyByTemperature(test: (temp: number) => boolean, label: string) {
  const values = (await getAllDrives()).flatMap((row) =>
    row.temp != null && row.whKm != null && test(row.temp) ? [row.whKm] : [],
  );
  const typical = median(values);
  return typical == null
    ? notRecorded(`There are no eligible drives ${label} with an energy estimate.`, href)
    : answer(
        `${wh(typical)} ${label}`,
        href,
        [
          { label: "Eligible drives with estimated energy use", value: num(values.length) },
          { op: "=", label: "Median estimated energy use", value: wh(typical) },
        ],
        [
          values.length < 5
            ? "Rough estimate from fewer than five drives."
            : "Based on the average outside temperature on each drive.",
        ],
      );
}

export const WINTER = [
  winter("loss", "How much range do I lose in the cold?", "cold range loss winter summer comparison", async () => {
    const s = await getSeasonCompare();
    if (s.winter.rangeKm == null || s.summer.rangeKm == null)
      return notRecorded("The comparison needs both cold and mild drives plus a pack estimate.", href);
    const change = s.summer.rangeKm - s.winter.rangeKm;
    return answer(
      change >= 0 ? `About ${km(change)} less in cold weather` : `About ${km(-change)} more in the cold sample`,
      href,
      [
        { label: s.summer.name, value: km(s.summer.rangeKm) },
        { op: "−", label: s.winter.name, value: km(s.winter.rangeKm) },
        { op: "=", label: "Estimated loss at full charge", value: km(change) },
      ],
      [`${s.winter.n} cold drives and ${s.summer.n} mild drives.`],
    );
  }),
  winter("below10", "What is my energy use below −10 °C?", "below minus ten winter efficiency", () =>
    energyByTemperature((t) => t < -10, "below −10 °C"),
  ),
  winter("mild", "What is my energy use in mild weather?", "warm temperate summer efficiency", () =>
    energyByTemperature((t) => t >= 15 && t < 25, "at 15 to under 25 °C"),
  ),
  winter(
    "coldest",
    "What was the coldest drive {period}?",
    "minimum outside temperature record",
    async ({ range }) => {
      const rows = (await getAllDrives()).filter((d) => d.temp != null && inDays(localDay(d.start), range));
      const best = rows.sort((a, b) => a.temp! - b.temp!)[0];
      return !best || best.temp == null
        ? notRecorded("No drives in the period have an outside temperature.", href)
        : answer(
            `${c(best.temp)} on the coldest drive`,
            `/drives/${best.id}`,
            [{ label: "Lowest average outside temperature on a drive", value: c(best.temp) }],
            [when(best.start)],
          );
    },
    true,
  ),
  winter(
    "cold-start",
    "How much more did cold starts cost {period}?",
    "first ten minutes cold warm extra energy",
    async ({ range }) => {
      const t = await getColdStartSummary(range);
      if (!t)
        return notRecorded(
          "No eligible cold drives in that period have power samples for both parts of the drive.",
          href,
        );
      const extra = `${num(Math.abs(t.extraPct))}%`;
      return answer(
        `${extra} ${t.extraPct < 0 ? "less" : "more"} energy per km in the first 10 minutes`,
        href,
        [
          { label: "Average energy use in the first 10 minutes", value: wh(t.first10Wh) },
          { label: "Average energy use after 10 minutes", value: wh(t.restWh) },
          { op: "=", label: "Mean percentage difference across drives", value: `${num(t.extraPct)}%` },
        ],
        [`${t.n} qualifying cold drives. This is an energy comparison.`],
      );
    },
    true,
  ),
  winter("real-range", "What is my real range at today's temperature?", "weather full range usable pack", async () => {
    const w = await temperatureRange();
    if (w.band?.rangeKm == null || w.band.wh == null || w.pack == null || w.t == null)
      return notRecorded("The Winter page has no usable full-charge estimate for today’s temperature band.", href);
    return answer(
      `About ${km(w.band.rangeKm)} at full charge`,
      href,
      [
        { label: "Estimated usable battery", value: `${num(w.pack, 1)} kWh` },
        { op: "÷", label: `Median use at ${c(w.t)}`, value: wh(w.band.wh) },
        { op: "=", label: "Estimated full range", value: km(w.band.rangeKm) },
      ],
      [`${w.band.n} drives in this temperature band.`],
    );
  }),
  winter(
    "seasons",
    "How does winter compare with summer in Wh/km?",
    "season energy comparison efficiency",
    async () => {
      const s = await getSeasonCompare();
      if (s.winter.wh == null || s.summer.wh == null)
        return notRecorded("Both temperature groups need drives with usable energy readings.", href);
      return answer(
        `${wh(s.winter.wh)} cold · ${wh(s.summer.wh)} mild`,
        href,
        [
          { label: s.winter.name, value: wh(s.winter.wh) },
          { op: "−", label: s.summer.name, value: wh(s.summer.wh) },
          { op: "=", label: "Cold minus mild", value: wh(s.winter.wh - s.summer.wh) },
        ],
        [`${s.winter.n} cold drives and ${s.summer.n} mild drives. Values are medians.`],
      );
    },
  ),
  winter(
    "starts",
    "How many drives started below 0 °C {period}?",
    "freezing starts outside temperature",
    async ({ range }) => {
      const [r] = await read<{ n: number; cold: number }>(
        `select count(p.outside_temp)::int as n, count(*) filter (where p.outside_temp < 0)::int as cold
         from drives d join positions p on p.id=d.start_position_id
        where d.car_id=$1 and d.end_date is not null and d.distance>=0.2
          and (d.start_date at time zone 'utc' at time zone $4)::date between $2::date and $3::date`,
        [carId, range.from, range.to, TZ],
      );
      if (!r?.n) return notRecorded("No starting outside temperatures are saved in that period.", href);
      return answer(`${num(r.cold)} drives started below 0 °C`, href, [
        { label: "Drives with a saved starting temperature", value: num(r.n) },
        { op: "=", label: "Starts below freezing", value: num(r.cold) },
      ]);
    },
    true,
  ),
  winter(
    "forecast",
    "What is today's forecast, and what does it do to my range?",
    "weather high low forecast outside range",
    async () => {
      const w = await getWinter();
      const f = await getWeatherStrip(w.bands, w.bestBand?.rangeKm ?? null);
      if (!f) return notRecorded("No forecast has been saved for today.", href);
      return answer(
        `${f.conditions ?? "Today"} · ${c(f.low)} to ${c(f.high)}`,
        href,
        [
          { label: "Forecast low", value: c(f.low) },
          { label: "Forecast high", value: c(f.high) },
          {
            label: "Range comparison from the Home weather card",
            value: f.effect ?? "No usable comparison for this temperature",
          },
        ],
        [f.effect ?? "Driving data is too sparse to estimate a range change at this temperature."],
      );
    },
  ),
  winter("best", "Which temperature gives me the best range?", "best temperature band efficient", async () => {
    const w = await getWinter();
    const b = w.bestBand;
    if (b?.rangeKm == null || b.wh == null)
      return notRecorded("A usable pack estimate and at least five drives in a temperature band are needed.", href);
    return answer(`${b.name} has the best measured band`, href, [
      { label: "Drives in the band", value: num(b.n) },
      { label: "Median consumption", value: wh(b.wh) },
      { op: "=", label: "Estimated full-charge range", value: km(b.rangeKm) },
    ]);
  }),
  winter(
    "preheat",
    "How much energy did preheating use {period}?",
    "preconditioning heating measured kwh",
    async () =>
      notRecorded(
        "TeslaMate sees whether preconditioning was active. It does not measure the energy it used separately.",
        href,
      ),
    true,
  ),
];
