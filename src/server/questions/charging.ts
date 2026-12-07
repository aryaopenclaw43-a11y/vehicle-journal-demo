import "server-only";

import { getParkedStretches } from "../charging-extra";
import { getAllDrives, localDay } from "../drive-data";
import { getChargingHealth } from "../health-extra";
import { type Charge, chargeCost, getCharges, getCostBook, getHomeEnergy, getPrices } from "../journal-data";
import { getHomeMoney } from "../money";
import { answer, empty, total } from "./answers";
import { dayName, dollars, inDays, notRecorded, num } from "./ctx";
import type { Question, Range } from "./types";

const href = "/charging";
const kwh = (n: number) => `${num(n, 1)} kWh`;
const rowsIn = async (range: Range) => (await getCharges()).filter((row) => inDays(row.day, range));
const noCharges = (range: Range) => empty(`No completed charges ${range.phrase}.`, href);

async function bill(range: Range) {
  const [rows, entries, prices, costs] = await Promise.all([
    rowsIn(range),
    getHomeEnergy(),
    getPrices(),
    getCostBook(),
  ]);
  const manual = entries.filter((row) => inDays(row.end, range));
  const home = rows.filter((row) => row.atHome);
  const away = rows.filter((row) => !row.atHome);
  const manualCost = total(manual, (row) => row.kwh * (prices.on("landlord", row.end) ?? 0));
  return {
    home,
    away,
    manualCost,
    homeCost: total(home, (row) => chargeCost(row, prices, costs).cost),
    awayCost: total(away, (row) => chargeCost(row, prices, costs).cost),
    manualKwh: total(manual, (row) => row.kwh),
    hasManual: manual.length > 0,
  };
}

function chargeAmount(row: Charge, label: string, count?: number) {
  return answer(
    `${kwh(row.added)} ${label}`,
    `/charging/${row.id}`,
    [
      ...(count == null ? [] : [{ label: "Completed charges compared", value: num(count) }]),
      { label: "Energy added to battery", value: kwh(row.added) },
    ],
    [dayName(row.day), row.place ?? "Place unknown"],
  );
}

const charging = (id: string, text: string, keywords: string, run: Question["answer"], period = true): Question => ({
  id: `chg-${id}`,
  category: "charging",
  text,
  keywords,
  blank: period ? "period" : undefined,
  answer: run,
});

export const CHARGING = [
  charging("cost", "How much did charging cost {period}?", "electricity spend total", async ({ range }) => {
    const b = await bill(range);
    if (!b.home.length && !b.away.length && !b.hasManual) return noCharges(range);
    return answer(`${dollars(b.homeCost + b.awayCost + b.manualCost)} for charging ${range.phrase}`, href, [
      { label: "Recorded home charging", value: dollars(b.homeCost) },
      { op: "+", label: "Entered home energy", value: dollars(b.manualCost) },
      { op: "+", label: "Away charging", value: dollars(b.awayCost) },
      { op: "=", label: "Total", value: dollars(b.homeCost + b.awayCost + b.manualCost) },
    ]);
  }),
  charging("added", "How many kWh did I add {period}?", "battery electricity energy", async ({ range }) => {
    const rows = await rowsIn(range);
    return rows.length
      ? answer(
          `${kwh(total(rows, (r) => r.added))} added ${range.phrase}`,
          href,
          [
            { label: "Completed recorded charges", value: num(rows.length) },
            { op: "=", label: "Energy added to the battery", value: kwh(total(rows, (r) => r.added)) },
          ],
          ["Manually entered home kWh are measured at the wall."],
        )
      : noCharges(range);
  }),
  charging("count", "How many times did I charge {period}?", "sessions plug count", async ({ range }) => {
    const rows = await rowsIn(range);
    return answer(`${num(rows.length)} completed ${rows.length === 1 ? "charge" : "charges"} ${range.phrase}`, href, [
      { op: "=", label: "Recorded charging sessions with an end time", value: num(rows.length) },
    ]);
  }),
  charging("home", "How much did I charge at home {period}?", "wall household landlord outlet", async ({ range }) => {
    const b = await bill(range);
    if (!b.home.length && !b.hasManual) return empty(`No home charging ${range.phrase}.`, href);
    const recorded = total(b.home, (r) => r.used);
    return answer(
      `${kwh(recorded + b.manualKwh)} charged at home ${range.phrase}`,
      href,
      [
        { label: "Recorded energy used at home", value: kwh(recorded) },
        { op: "+", label: "Entered energy from the wall", value: kwh(b.manualKwh) },
        { op: "=", label: "Home energy", value: kwh(recorded + b.manualKwh) },
      ],
      [`${num(b.home.length)} recorded home sessions. TeslaMate uses battery energy when wall energy is missing.`],
    );
  }),
  charging(
    "away",
    "How much did I charge away from home {period}?",
    "public charger away energy",
    async ({ range }) => {
      const rows = (await rowsIn(range)).filter((r) => !r.atHome);
      const energy = kwh(total(rows, (r) => r.used));
      return rows.length
        ? answer(`${energy} charged away from home ${range.phrase}`, href, [
            { label: "Completed away charges", value: num(rows.length) },
            { op: "=", label: "Energy used", value: energy },
          ])
        : empty(`No away charging ${range.phrase}.`, href);
    },
  ),
  charging(
    "landlord",
    "What is the landlord bill for {period}?",
    "report pdf hydro home utility statement",
    async ({ range }) => {
      const b = await bill(range);
      const cost = dollars(b.homeCost + b.manualCost);
      return answer(
        `${cost} for home charging`,
        `${href}?month=${range.to.slice(0, 7)}`,
        [
          { label: "Recorded home energy at the landlord rate", value: dollars(b.homeCost) },
          { op: "+", label: "Entered home energy at the rate on its last day", value: dollars(b.manualCost) },
          { op: "=", label: "Landlord bill", value: cost },
        ],
        [`Period: ${range.label}. The Charging page opens a monthly statement.`],
      );
    },
  ),
  charging("cost-km", "What did one km cost in electricity {period}?", "wall cost per kilometre", async ({ range }) => {
    const home = await getHomeMoney();
    const [drives, b] = await Promise.all([getAllDrives(), bill(range)]);
    const km = total(
      drives.filter((d) => inDays(localDay(d.start), range)),
      (d) => d.km,
    );
    if (!km) return empty(`No recorded driving ${range.phrase}.`, href);
    const rate = home.basis.elecPerKm;
    return answer(
      `${num(rate * 100, 1)}¢ per km in electricity`,
      "/money",
      [
        { label: "Wall energy per km", value: `${num(home.basis.wallKwhPer100 / 100, 3)} kWh` },
        {
          op: "×",
          label: "Average electricity rate",
          value: `${dollars(rate / (home.basis.wallKwhPer100 / 100 || 1))}/kWh`,
        },
        { op: "=", label: "Estimated cost per km", value: `${num(rate * 100, 1)}¢` },
      ],
      [
        "The Money page uses a historical electricity rate and energy-per-km estimate.",
        `${dollars(b.homeCost + b.awayCost + b.manualCost)} in charging sessions and entries ${range.phrase}.`,
      ],
    );
  }),
  charging(
    "efficiency",
    "What was my average energy use in Wh/km {period}?",
    "efficiency watt hours consumption",
    async ({ range }) => {
      const rows = (await getAllDrives()).filter((d) => d.whKm != null && inDays(localDay(d.start), range));
      if (!rows.length)
        return notRecorded("No eligible drives have a usable energy estimate in that period.", "/drives");
      const distance = total(rows, (d) => d.km);
      const energy = total(rows, (d) => (d.whKm ?? 0) * d.km);
      return answer(
        `${num(energy / distance)} Wh/km ${range.phrase}`,
        "/drives",
        [
          { label: "Estimated energy on eligible drives", value: `${num(energy)} Wh` },
          { op: "÷", label: "Distance of those drives", value: `${num(distance, 1)} km` },
          { op: "=", label: "Distance-weighted energy use", value: `${num(energy / distance)} Wh/km` },
        ],
        [`${num(rows.length)} drives with usable rated-range readings.`],
      );
    },
  ),
  charging(
    "fast",
    "How much of my charging was fast charging {period}?",
    "dc supercharger percentage share",
    async ({ range }) => {
      const rows = await rowsIn(range);
      const added = total(rows, (r) => r.added);
      if (!added) return noCharges(range);
      const fast = total(
        rows.filter((r) => r.kind === "DC fast"),
        (r) => r.added,
      );
      const share = `${num((100 * fast) / added, 1)}%`;
      return answer(
        `${share} of battery energy came from fast charging`,
        href,
        [
          { label: "Energy added by DC fast chargers", value: kwh(fast) },
          { op: "÷", label: "Recorded energy added", value: kwh(added) },
          { op: "=", label: "Fast-charge share", value: share },
        ],
        ["Uses the Charging page’s voltage and power classification."],
      );
    },
  ),
  charging("biggest", "What was my biggest charge {period}?", "largest biggest session battery", async ({ range }) => {
    const rows = await rowsIn(range);
    const best = rows.filter((r) => r.added > 0).sort((a, b) => b.added - a.added)[0];
    return best ? chargeAmount(best, "in the biggest charge", rows.length) : noCharges(range);
  }),
  charging("time", "How long did the car spend charging {period}?", "duration hours minutes", async ({ range }) => {
    const rows = await rowsIn(range);
    if (!rows.length) return noCharges(range);
    const minutes = total(rows, (r) => r.minutes);
    return answer(`${num(minutes / 60, 1)} h charging ${range.phrase}`, href, [
      { label: "Completed charges", value: num(rows.length) },
      { label: "Total session time", value: `${num(minutes)} min` },
      { op: "÷", label: "Minutes per hour", value: "60" },
    ]);
  }),
  charging(
    "last",
    "When did I last charge, and how much?",
    "recent last session",
    async () => {
      const row = (await getCharges()).at(-1);
      return row
        ? chargeAmount(row, "added in the last completed charge")
        : empty("No completed charge recorded.", href);
    },
    false,
  ),
  charging(
    "place",
    "Where do I charge most often?",
    "frequent favourite spot place",
    async () => {
      const places = new Map<string, number>();
      for (const row of await getCharges()) {
        const place = row.atHome ? "Home" : row.place;
        if (place) places.set(place, (places.get(place) ?? 0) + 1);
      }
      const [best, ...others] = [...places].sort((a, b) => b[1] - a[1]);
      if (!best) return notRecorded("No completed charges have a named place.", href);
      const ties = [best, ...others.filter((row) => row[1] === best[1])];
      return answer(
        ties.map((row) => row[0]).join(", "),
        "/charging/map",
        [{ label: "Most recorded sessions at a named place", value: num(best[1]) }],
        [ties.length > 1 ? "Joint most frequent charging spots." : "Your most frequent recorded charging spot."],
      );
    },
    false,
  ),
  charging(
    "drain",
    "How much energy did the car lose while parked {period}?",
    "phantom vampire standby drain",
    async ({ range }) => {
      const [stretches, pack] = await Promise.all([getParkedStretches(), getChargingHealth()]);
      const nights = stretches.filter((row) => inDays(localDay(row.from), range));
      if (!nights.length || pack.usable == null)
        return notRecorded("An energy estimate needs recorded parked stretches and a usable pack estimate.", href);
      const points = total(nights, (row) => row.lostPct);
      const estimate = kwh((points / 100) * pack.usable);
      return answer(
        `About ${estimate} lost while parked`,
        href,
        [
          { label: "Battery drop summed across parked stretches", value: `${num(points)} percentage points` },
          { op: "×", label: "Estimated energy per battery percentage point", value: kwh(pack.usable / 100) },
          { op: "=", label: "Estimated parked loss", value: estimate },
        ],
        ["Counts the entire stretch on its starting day. Includes recorded stretches over 3 hours with no charging."],
      );
    },
  ),
];
