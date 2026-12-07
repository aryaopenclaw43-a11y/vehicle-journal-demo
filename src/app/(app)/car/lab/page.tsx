import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { offsetDay } from "@/lib/timeline";
import { fitWeatherEfficiency, weatherIndex } from "@/lib/weather-efficiency";
import { getAllDrives, localDay } from "@/server/drive-data";
import { today } from "@/server/journal-data";
import { getEarningRows, share } from "@/server/uber";

import { LabChart, type LabRow } from "./chart";
import { Experiments } from "./experiments";

export const metadata: Metadata = { title: "Chart Lab" };

export default async function LabPage() {
  const jar = await cookies();
  const header = (
    <PageHeader title="Chart Lab" actions={
      <Link href="/car/myths" className="inline-flex min-h-11 items-center rounded-lg border px-3 text-champagne">Myth Lab</Link>
    } />
  );
  if (jar.get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>Chart Lab’s recorded data is hidden in Demo.</p></div>;
  const [history, earnings] = await Promise.all([getAllDrives(), getEarningRows()]);
  const now = today();
  const from = offsetDay(now, -364);
  const recent = history.filter((drive) => localDay(drive.start) >= from);
  const drives = recent.map((drive): LabRow => ({
    id: String(drive.id), day: localDay(drive.start),
    fields: {
      km: drive.km, minutes: drive.minutes, temp: drive.temp ?? undefined, wh: drive.whKm ?? undefined,
      speed: drive.speedMax ?? undefined, power: drive.powerMax ?? undefined,
    },
  }));
  const byDay = Map.groupBy(recent, (drive) => localDay(drive.start));
  const days: LabRow[] = [];
  for (let day = now; day >= from; day = offsetDay(day, -1)) {
    const trips = byDay.get(day) ?? [];
    const entries = earnings.filter(({ start, end }) => start <= day && end >= day);
    if (!trips.length && !entries.length) continue;
    const temps = trips.flatMap(({ temp }) => temp == null ? [] : [temp]);
    const km = trips.reduce((sum, drive) => sum + drive.km, 0);
    days.push({
      id: day, day,
      fields: {
        weekday: (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7 + 1,
        earnings: entries.length ? entries.reduce((sum, entry) => sum + share(entry, day, day, "amount") + share(entry, day, day, "tips"), 0) : undefined,
        km: trips.length ? km : undefined,
        count: trips.length,
        minutes: trips.length ? trips.reduce((sum, drive) => sum + drive.minutes, 0) : undefined,
        temp: temps.length ? temps.reduce((sum, temp) => sum + temp, 0) / temps.length : undefined,
        wh: km > 0 && trips.every((drive) => drive.whKm != null)
          ? trips.reduce((sum, drive) => sum + (drive.whKm ?? 0) * drive.km, 0) / km
          : undefined,
      },
    });
  }
  const fit = fitWeatherEfficiency(history);
  const scores = fit ? [...Map.groupBy(history, (drive) => localDay(drive.start))].flatMap(([day, records]) => {
    const values = records.map((drive) => weatherIndex(fit, drive)).filter((value): value is number => value !== null);
    return values.length ? [{ day, index: values.reduce((sum, value) => sum + value, 0) / values.length }] : [];
  }) : [];
  return <div className="grid gap-4">{header}<DiscreetPanel><LabChart drives={drives} days={days} today={now} /><Experiments scores={scores} today={now} /></DiscreetPanel></div>;
}
