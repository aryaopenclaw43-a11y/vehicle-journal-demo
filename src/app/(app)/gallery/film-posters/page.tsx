import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { photoScenes } from "@/lib/scenes";
import { getAllDrives, localDay } from "@/server/drive-data";
import { getCharges } from "@/server/journal-data";

import { FilmPoster } from "./poster";

export const metadata: Metadata = { title: "Monthly film posters" };

const sceneByMonth = [
  "frozen-lake", "frozen-lake", "frozen-lake", "prairie-rain", "prairie-rain", "boreal-lake",
  "boreal-lake", "boreal-lake", "autumn-tunnel", "autumn-tunnel", "autumn-tunnel", "frozen-lake",
];
const format = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 });
const months = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });

type Month = { drives: number; km: number; charges: number; temperatureTotal: number; temperatureMinutes: number };

export default async function FilmPosters({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [query, jar] = await Promise.all([searchParams, cookies()]);
  const header = <header className="grid gap-2">
    <h1 className="t-serif text-4xl">Monthly film posters</h1>
    <nav className="flex flex-wrap gap-4" aria-label="Keepsake collections">
      <Link href="/gallery" className="inline-flex min-h-11 items-center text-champagne underline">The Gallery</Link>
      <Link href="/print" className="inline-flex min-h-11 items-center text-champagne underline">Print Shop</Link>
    </nav>
  </header>;
  if (jar.get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>Recorded film posters are hidden in Demo.</p></div>;

  const [drives, charges] = await Promise.all([getAllDrives(), getCharges()]);
  const byMonth = new Map<string, Month>();
  const forMonth = (key: string) => {
    const existing = byMonth.get(key);
    if (existing) return existing;
    const month = { drives: 0, km: 0, charges: 0, temperatureTotal: 0, temperatureMinutes: 0 };
    byMonth.set(key, month);
    return month;
  };
  for (const drive of drives) {
    const month = forMonth(localDay(drive.start).slice(0, 7));
    month.drives += 1;
    month.km += drive.km;
    if (drive.temp !== null && drive.minutes > 0) {
      month.temperatureTotal += drive.temp * drive.minutes;
      month.temperatureMinutes += drive.minutes;
    }
  }
  for (const charge of charges) forMonth(charge.day.slice(0, 7)).charges += 1;
  const choices = [...byMonth.keys()].sort().reverse();
  const current = query.month && byMonth.has(query.month) ? query.month : choices[0];
  const month = byMonth.get(current);
  if (!month) return <div className="grid gap-4">{header}<p>Posters appear after a drive or charge has been recorded.</p></div>;
  const monthLabel = (key: string) => months.format(new Date(`${key}-01T12:00:00Z`));
  const label = monthLabel(current);
  const records = [...byMonth.values()];
  const temperature = (item: Month) => item.temperatureMinutes ? item.temperatureTotal / item.temperatureMinutes : null;
  const mean = temperature(month);
  const comparisons = records.flatMap((item) => item !== month ? [item] : []);
  const otherTemperatures = comparisons.flatMap((item) => {
    const average = temperature(item);
    return average === null ? [] : [average];
  });
  let title = `${label} on the Road`;
  if (mean !== null && otherTemperatures.length && otherTemperatures.every((value) => mean < value)) title = "The Coldest Month";
  else if (month.km > 0 && comparisons.length && comparisons.every((item) => month.km > item.km)) title = "The Longest Month";
  else if (month.charges > 0 && comparisons.length && comparisons.every((item) => month.charges > item.charges)) title = "The Charging Month";
  const credits = [
    `Starring ${format.format(month.km)} km over ${month.drives} ${month.drives === 1 ? "drive" : "drives"}`,
    `Featuring ${month.charges} ${month.charges === 1 ? "charge" : "charges"}`,
    ...(mean === null ? [] : [`Average drive temperature ${format.format(mean)} °C`]),
  ];
  const scene = photoScenes.find(({ id }) => id === sceneByMonth[Number(current.slice(-2)) - 1]);

  return <div className="mx-auto grid w-full max-w-3xl gap-4">
    {header}
    <DiscreetPanel>
      <form action="/gallery/film-posters" className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">Recorded month
          <select name="month" defaultValue={current} className="min-h-11 rounded-xl border bg-surface-2 px-3">
            {choices.map((key) => <option key={key} value={key}>{monthLabel(key)}</option>)}
          </select>
        </label>
        <button type="submit" className="min-h-11 rounded-xl border px-3">Show poster</button>
      </form>
      <FilmPoster month={current} label={label} title={title} credits={credits} scene={scene?.portrait?.large ?? scene?.still.large} sceneLabel={scene?.label} />
    </DiscreetPanel>
  </div>;
}
