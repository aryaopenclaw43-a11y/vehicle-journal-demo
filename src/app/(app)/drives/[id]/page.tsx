import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GitCompareArrows } from "lucide-react";

import { Stat } from "@/components/kit";
import { DriveTicket } from "@/components/drive-ticket";
import { Btn } from "@/components/kit/button";
import { PageHeader } from "@/components/page-header";
import { read } from "@/server/db";
import { getAllDrives, getDriveDetail } from "@/server/drive-data";
import { pickTiles } from "@/server/map-tiles";
import { getSettings, sStr, TZ } from "@/server/journal-data";
import { listPhotos } from "@/server/uploads";
import { getRouteMarks } from "@/server/route-library";

import { getAutopsy } from "@/server/autopsy";
import { earningAreas } from "@/server/earning-areas";
import { TripEstimate } from "./trip-estimate";

import { chauffeurScore } from "@/lib/chauffeur";
import { fitWeatherEfficiency, weatherIndex } from "@/lib/weather-efficiency";

import { AutopsyCard } from "./_components/autopsy";
import { ChauffeurCard } from "./_components/chauffeur";
import { DriveView } from "./_components/drive-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Drive" };

export default async function DrivePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ play?: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [detail, settings, jar, noteRows, photos] = await Promise.all([
    getDriveDetail(id),
    getSettings(),
    cookies(),
    read<{ body: string }>("select body from journal.drive_notes where drive_id = $1", [id]),
    listPhotos("drive", id),
  ]);
  if (!detail) notFound();
  const d = detail.drive;
  const allocation = d.tag === "uber" && jar.get("demo")?.value !== "1"
    ? (await earningAreas().catch(() => null))?.allocations.get(d.id)
    : undefined;
  const place = (p: string | null) => (p ? p.split(",")[0] : "Unknown place");
  const when = d.start.toLocaleString("en-CA", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: TZ });
  const tiles = pickTiles(settings);
  // G4 (13): the quickest earlier drive between the same two places.
  const [all, marks] = await Promise.all([
    getAllDrives().catch(() => []),
    jar.get("demo")?.value !== "1" ? getRouteMarks([id]).catch(() => undefined) : undefined,
  ]);
  const me = all.find((x) => x.id === id);
  const bestRun = me?.from && me.to ? all.filter((x) => x.id !== id && x.from === me.from && x.to === me.to && x.start < me.start && x.minutes > 0).sort((a, b) => a.minutes - b.minutes)[0] : undefined;
  const fairFit = fitWeatherEfficiency(all);
  const fair = fairFit ? weatherIndex(fairFit, { km: d.km, temp: d.temp, whKm: d.whKm }) : null;
  const fairNote = fair == null ? undefined : `${Math.round(fair)} for the weather (100 is normal)`;
  const autopsy = await getAutopsy(id).catch(() => null);
  const chauffeur = chauffeurScore(detail.series.t, detail.series.speed, d.km);
  const best = bestRun ? { id: bestRun.id, minutes: Math.round(bestRun.minutes), km: bestRun.km, whKm: bestRun.whKm, when: bestRun.start.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: TZ }) } : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        className="max-md:flex-nowrap max-md:items-start"
        title={
          <>
            <span data-private>{place(d.from)} → {place(d.to)}</span>
          </>
        }
        sub={when}
        actions={
          <Btn asChild className="max-md:size-11 max-md:px-0" aria-label="Compare with another drive">
            <Link href={`/drives/compare?a=${id}`}>
              <GitCompareArrows aria-hidden />
              <span className="max-md:sr-only">Compare</span>
            </Link>
          </Btn>
        }
      />
      <DriveView key={id} autoplay={(await searchParams).play === "1"}
        strip={[
          ["Distance", `${d.km.toFixed(1)} km`],
          ["Time", `${d.minutes} min`],
          ["Energy", d.whKm == null ? "–" : `${Math.round(d.whKm)} Wh/km${fair == null ? "" : ` (${Math.round(fair)} fair)`}`],
          ["Outside", d.temp == null ? "–" : `${Math.round(d.temp)} °C`.replace("-", "−")],
          ["Top speed", d.speedMax == null ? "–" : `${Math.round(d.speedMax)} km/h`],
        ]}
        detail={{ series: detail.series, hasElevation: detail.hasElevation, eff: detail.eff, speeds: detail.speeds, cold: detail.cold, startBattery: detail.startBattery, endBattery: detail.endBattery }}
        summary={{ id, km: d.km, minutes: d.minutes, whKm: d.whKm, temp: d.temp, speedMax: d.speedMax, powerMax: d.powerMax, tag: d.tag }}
        note={noteRows[0]?.body ?? ""}
        photos={photos.map((p) => ({ id: p.id, filename: p.filename }))}
        tiles={tiles}
        theme={jar.get("theme")?.value === "light" ? "light" : "dark"}
        best={best}
        posterInfo={{ title: `${place(d.from)} to ${place(d.to)}`, sub: when, from: place(d.from), to: place(d.to) }}
      />
      <nav className="flex flex-wrap gap-2" aria-label="Explore this drive">
        <Btn asChild><Link href={`/drives/${id}/similar`}>More like this</Link></Btn>
        <Btn asChild><Link href={`/drives/${id}/seat`}>Driver’s Seat</Link></Btn>
        <Btn asChild><Link href={`/drives/streets?drive=${id}`}>Costly moments</Link></Btn>
      </nav>
      {allocation && <TripEstimate {...allocation} />}
      <DriveTicket
        id={id}
        from={d.from}
        to={d.to}
        time={d.start.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", timeZone: TZ })}
        minutes={d.minutes}
        km={d.km}
        whKm={d.whKm}
        tag={d.tag}
        mark={marks?.get(id)}
        className="rounded-[20px] border bg-surface-1 p-4 md:hidden"
      />
      <div className="grid grid-cols-2 gap-3 max-md:hidden md:gap-4 lg:grid-cols-5">
        <Stat label="Distance" value={d.km.toFixed(1)} unit="km" />
        <Stat label="Time" value={`${d.minutes}`} unit="min" />
        <Stat label="Energy" value={d.whKm == null ? "–" : String(Math.round(d.whKm))} unit={d.whKm == null ? undefined : "Wh/km"} note={[detail.startBattery != null && detail.endBattery != null ? `${detail.startBattery}% to ${detail.endBattery}%` : null, fairNote].filter(Boolean).join(" · ") || undefined} />
        <Stat label="Outside" value={d.temp == null ? "–" : `${Math.round(d.temp)}`.replace("-", "−")} unit={d.temp == null ? undefined : "°C"} />
        <Stat label="Top speed" value={d.speedMax == null ? "–" : String(Math.round(d.speedMax))} unit={d.speedMax == null ? undefined : "km/h"} />
      </div>
      {autopsy && <AutopsyCard a={autopsy} />}
      {chauffeur && <ChauffeurCard c={chauffeur} />}
    </div>
  );
}
