import "server-only";

import { money } from "@/lib/format";
import { getBattery } from "./battery";
import { getAllDrives } from "./drive-data";
import { getCharges } from "./journal-data";
import { getMoneyPage } from "./money";
import { getCarSnapshot } from "./snapshot";
import { getWinter } from "./winter";

const number = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 });
const unavailable = "Unavailable";

export async function windowStickerFacts(): Promise<[string, string][]> {
  const [drives, battery, charges, costs, winter, snapshot] = await Promise.all([
    getAllDrives(), getBattery().catch(() => null), getCharges().catch(() => null),
    getMoneyPage().then((page) => page.costs).catch(() => null), getWinter().catch(() => null), getCarSnapshot().catch(() => null),
  ]);
  const measured = drives.filter(({ whKm }) => whKm !== null);
  const measuredKm = measured.reduce((sum, drive) => sum + drive.km, 0);
  const efficiency = measuredKm > 0 ? measured.reduce((sum, drive) => sum + (drive.whKm ?? 0) * drive.km, 0) / measuredKm : null;
  const distance = drives.reduce((sum, drive) => sum + drive.km, 0);
  const cold = winter?.bands.find(({ band }) => band === -20);
  const home = charges?.filter(({ atHome }) => atHome).length ?? 0;
  const saved = snapshot?.saved;
  const odometer = battery?.odometer ?? saved?.odometer;
  const longest = drives.reduce((max, drive) => Math.max(max, drive.km), 0);
  return [
    ["Odometer", odometer == null ? unavailable : `${number.format(odometer)} km`],
    ["Recorded distance", `${number.format(distance)} km over ${number.format(drives.length)} drives`],
    ["Average drive efficiency", efficiency === null ? unavailable : `${number.format(efficiency)} Wh/km estimated from recorded range loss`],
    ["Allocated cost per kilometre", costs && costs.km > 0 ? `${money(costs.spreadTotal / costs.km, true)} CAD/km estimated` : unavailable],
    ["Cold-weather range (−20 to −15 °C)", cold?.rangeKm == null ? "Insufficient cold-weather or usable battery samples" : `${number.format(cold.rangeKm)} km estimated from ${cold.n} drives${cold.rough ? " (small sample)" : ""}`],
    ["Estimated battery health", battery?.health == null ? unavailable : `${battery.health.toFixed(1)}% of the first measured full-charge range`],
    ["Home charging share", charges?.length ? `${number.format(home / charges.length * 100)}% of recorded sessions (${home} of ${charges.length})` : unavailable],
    ["Battery charge (last saved)", saved?.battery == null ? unavailable : `${number.format(saved.battery)}%`],
    ["Rated range at that charge", saved?.range == null ? unavailable : `${number.format(saved.range)} km`],
    ["Recorded time at the wheel", `${number.format(drives.reduce((sum, drive) => sum + drive.minutes, 0) / 60)} hours`],
    ["Longest recorded drive", longest ? `${longest.toFixed(1)} km` : "None yet"],
    ["Recording since", drives.length ? drives.at(-1)!.start.toLocaleDateString("en-CA", { dateStyle: "long", timeZone: "UTC" }) : "None yet"],
    ["Mounted tire set", snapshot?.tireOn ?? unavailable],
    ["Medals earned", snapshot ? String(snapshot.medals) : unavailable],
  ];
}
