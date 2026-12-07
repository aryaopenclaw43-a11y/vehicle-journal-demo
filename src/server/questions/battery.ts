import "server-only";

import { getBattery } from "../battery";
import { getGlance } from "../car-glance";
import { getTomorrowPlan } from "../car-plan";
import { read } from "../db";
import { getChargingHealth } from "../health-extra";
import { getCharges, TZ } from "../journal-data";
import { carId } from "../live";
import { getWinter } from "../winter";
import { answer, empty, median, when } from "./answers";
import { inDays, notRecorded, num } from "./ctx";
import type { Question } from "./types";

const href = "/battery";
const battery = (id: string, text: string, keywords: string, run: Question["answer"], period = false): Question => ({
  id: "bat-" + id,
  category: "battery",
  text,
  keywords,
  blank: period ? "period" : undefined,
  answer: run,
});
const pct = (n: number) => `${num(n, 1)}%`;
const km = (n: number) => `${num(n, 1)} km`;
const noReadings = () => notRecorded("There are no usable high-charge rated-range readings yet.", href);

export async function temperatureRange() {
  const w = await getWinter();
  const t = w.now.temp;
  const band = t == null ? null : w.bands.find((b) => t >= b.band && t < b.band + 5);
  return { t, band, pack: w.usableKwh };
}

export const BATTERY = [
  battery("health", "What is the battery's health now?", "degradation state of health soh", async () => {
    const b = await getBattery();
    if (b.health == null || !Number.isFinite(b.health)) return noReadings();
    return answer(
      `About ${pct(b.health)} battery health`,
      href,
      [
        { label: "Reference rated range", value: km(b.baseline) },
        { label: "Recent high-charge readings averaged", value: num(b.points.slice(-3).length) },
        { op: "=", label: "Average rated range as a share of reference", value: pct(b.health) },
      ],
      [
        b.rough
          ? "Rough estimate from less than six months of readings."
          : "Estimated from saved rated-range readings.",
      ],
    );
  }),
  battery(
    "lost",
    "How much range has the battery lost since new?",
    "degradation original rated range baseline",
    async () => {
      const b = await getBattery();
      if (!b.latest || b.baseline <= 0) return noReadings();
      const loss = b.baseline - b.latest.km;
      return answer(
        loss < 0 ? `${km(-loss)} above the baseline` : `${km(loss)} below the baseline`,
        href,
        [
          { label: "Configured or early rated-range baseline", value: km(b.baseline) },
          { op: "−", label: "Latest rated range scaled to full", value: km(b.latest.km) },
          { op: "=", label: "Estimated change from baseline", value: km(loss) },
        ],
        ["The baseline may be an early TeslaMate reading if original rated range was never entered."],
      );
    },
  ),
  battery("full", "What is the range at 100% now?", "full rated kilometres", async () => {
    const { latest } = await getBattery();
    if (!latest) return noReadings();
    return answer(
      `${km(latest.km)} rated range at 100%`,
      href,
      [
        { label: "Most recent day with a usable high-charge reading", value: latest.day },
        { op: "=", label: "Rated range divided by the recorded charge fraction", value: km(latest.km) },
      ],
      ["Rated-range estimate from the latest qualifying charge."],
    );
  }),
  battery(
    "home",
    "What battery level do I usually arrive home with?",
    "home arrival state of charge typical",
    async () => {
      const { getAllDrives } = await import("../drive-data");
      const ids = (await getAllDrives()).filter((d) => d.to?.split(",")[0].toLowerCase() === "home").map((d) => d.id);
      if (!ids.length) return notRecorded("No completed drives are labeled as arriving at Home.", "/drives/places");
      const rows = await read<{ pct: number }>(
        "select p.battery_level as pct from drives d join positions p on p.id=d.end_position_id where d.id=any($1::int[]) and d.car_id=$2 and p.battery_level is not null",
        [ids, carId],
      );
      const typical = median(rows.map((r) => r.pct));
      return typical == null
        ? notRecorded("There are no saved charge readings at Home arrivals.", href)
        : answer(`Usually ${pct(typical)} on arrival at Home`, href, [
            { label: "Home arrivals with a reading", value: num(rows.length) },
            { op: "=", label: "Median battery level", value: pct(typical) },
          ]);
    },
  ),
  battery(
    "low",
    "What was the lowest the battery got {period}?",
    "minimum low charge percent",
    async ({ range }) => {
      const [r] = await read<{ pct: number; date: Date }>(
        `select battery_level as pct,date from positions where car_id=$1 and battery_level is not null
         and date >= (($2::date::timestamp at time zone $4) at time zone 'utc')
         and date < ((($3::date + 1)::timestamp at time zone $4) at time zone 'utc')
       order by battery_level, date limit 1`,
        [carId, range.from, range.to, TZ],
      );
      return r
        ? answer(
            `${pct(r.pct)} was the lowest recorded level`,
            href,
            [{ label: "Minimum of saved battery readings", value: pct(r.pct) }],
            [when(r.date)],
          )
        : notRecorded("No battery levels are saved for that period.", href);
    },
    true,
  ),
  battery(
    "above90",
    "How often did I charge above 90% {period}?",
    "charge sessions high state of charge ninety",
    async ({ range }) => {
      const rows = (await getCharges()).filter((r) => inDays(r.day, range) && r.endPct != null);
      if (!rows.length) return empty(`No completed charges with an ending level ${range.phrase}.`, href);
      const high = rows.filter((r) => r.endPct > 90).length;
      return answer(`${num(high)} of ${num(rows.length)} charges ended above 90%`, href, [
        { label: "Charges ending above 90%", value: num(high) },
        { op: "÷", label: "Charges with a saved ending level", value: num(rows.length) },
        { op: "=", label: "Share", value: pct((high / rows.length) * 100) },
      ]);
    },
    true,
  ),
  battery("cycles", "How many full charge cycles has the battery done?", "equivalent full pack cycles", async () => {
    const h = await getChargingHealth();
    if (h.cycles == null || h.usable == null)
      return notRecorded("A full-cycle estimate needs enough large charges to estimate usable pack energy.", href);
    return answer(
      `About ${num(h.cycles, 1)} equivalent full cycles`,
      href,
      [
        { label: "Recorded battery energy added", value: `${num(h.totalKwh, 1)} kWh` },
        { op: "÷", label: "Estimated usable pack", value: `${num(h.usable, 1)} kWh` },
        { op: "=", label: "Equivalent full cycles", value: num(h.cycles, 1) },
      ],
      ["Covers recorded charging history."],
    );
  }),
  battery(
    "forecast",
    "What is the forecast battery health at 200,000 km?",
    "projection predicted degradation trend",
    async () => {
      const b = await getBattery();
      if (!b.fit || b.spreadKm < 2000 || b.fit.slope >= 0 || b.odometer >= 200000)
        return notRecorded(
          "The Battery page needs a declining trend and at least 2,000 km of spread to project ahead.",
          href,
        );
      const projected = b.fit.intercept + 200000 * b.fit.slope;
      if (projected <= 0 || projected > 100)
        return notRecorded("The fitted trend does not give a plausible percentage at 200,000 km.", href);
      return answer(
        `About ${pct(projected)} at 200,000 km`,
        href,
        [
          { label: "Fitted change per 10,000 km", value: `${num(b.fit.perTenThousandKm, 2)} percentage points` },
          { label: "Span of readings behind the fit", value: km(b.spreadKm) },
          { op: "=", label: "Straight-line estimate at 200,000 km", value: pct(projected) },
        ],
        ["Long-range estimate. Future battery wear may follow a different trend."],
      );
    },
  ),
  battery(
    "current-range",
    "How far can I drive on the charge I have now, at today's temperature?",
    "real range remaining weather battery",
    async () => {
      const [w, g] = await Promise.all([temperatureRange(), getGlance()]);
      if (w.band?.rangeKm == null || w.t == null || g.batteryPercent == null)
        return notRecorded("A current battery reading and a driven temperature band are both needed.", "/winter");
      const range = km((w.band.rangeKm * g.batteryPercent) / 100);
      return answer(
        `About ${range} on the current charge`,
        "/winter",
        [
          { label: `Estimated full-charge range at ${num(w.t, 1)} °C`, value: km(w.band.rangeKm) },
          { op: "×", label: "Latest available charge", value: pct(g.batteryPercent) },
          { op: "=", label: "Estimated remaining range", value: range },
        ],
        [
          w.band.rough
            ? "Rough estimate from fewer than five drives in this temperature band."
            : "Based on the Winter page’s temperature band.",
        ],
      );
    },
  ),
  battery("daily", "How much battery does my usual day use?", "daily consumption typical battery percent", async () => {
    const { localDay, getAllDrives } = await import("../drive-data");
    const [drives, pack] = await Promise.all([getAllDrives(), getChargingHealth()]);
    const byDay = new Map<string, number>();
    for (const d of drives)
      if (d.whKm != null) {
        const day = localDay(d.start);
        byDay.set(day, (byDay.get(day) ?? 0) + (d.km * d.whKm) / 1000);
      }
    const daily = median([...byDay.values()]);
    if (daily == null || pack.usable == null)
      return notRecorded("There is not enough saved driving and charging data to estimate a typical day.", href);
    const use = pct((100 * daily) / pack.usable);
    return answer(
      `About ${use} on a typical recorded driving day`,
      href,
      [
        { label: "Median daily energy on drives with an efficiency estimate", value: `${num(daily, 1)} kWh` },
        { op: "÷", label: "Estimated usable pack", value: `${num(pack.usable, 1)} kWh` },
        { op: "=", label: "Typical share of a full battery", value: use },
      ],
      [`${num(byDay.size)} driving days. Stationary use and drives without estimates are excluded.`],
    );
  }),
  battery("tomorrow", "Is there enough charge for tomorrow?", "readiness plug in tomorrow reserve", async () => {
    const plan = await getTomorrowPlan();
    return !plan || plan.verdict === "unknown"
      ? notRecorded("Tomorrow’s estimate needs a battery level, a usable pack estimate and drive efficiency.", "/")
      : answer(
          plan.verdict === "enough" ? "Enough charge for tomorrow" : "Plan to charge for tomorrow",
          "/",
          plan.math,
          [plan.line],
        );
  }),
  battery("limit", "What charge limit is set on the car?", "charging target maximum limit soc", async () => {
    const g = await getGlance();
    return g.chargeLimitPercent == null
      ? notRecorded("The live feed has not supplied the charge-limit setting yet.", href)
      : answer(`${pct(g.chargeLimitPercent)} charge limit`, href, [
          { label: "Latest charge-limit setting from the car", value: pct(g.chargeLimitPercent) },
        ]);
  }),
];
