import type { Metadata } from "next";
import { cookies } from "next/headers";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { getChargerSpots } from "@/server/charging-extra";
import { pickTiles } from "@/server/map-tiles";
import { getSettings, sStr } from "@/server/journal-data";

import { SpotsMap } from "./_spots";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charger map" };

export default async function ChargerMapPage() {
  const [spots, settings, jar] = await Promise.all([getChargerSpots(), getSettings(), cookies()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Charger map"
        info={
          <InfoButton title="Charger map">
            <p>Every place the car has charged. Bigger circles mean more energy taken there. Tap one for the number of sessions, the average cost per kWh and the average power.</p>
          </InfoButton>
        }
      />
      <SpotsMap
        spots={spots.map((s) => ({
          lon: s.lon,
          lat: s.lat,
          kwh: s.kwh,
          title: s.place.split(",")[0],
          lines: [`${s.sessions} ${s.sessions === 1 ? "session" : "sessions"}, ${s.kwh.toFixed(0)} kWh`, s.avgCostPerKwh == null ? "no cost" : `average $${s.avgCostPerKwh.toFixed(3)} per kWh`, s.avgKw == null ? "average power unknown" : `average ${s.avgKw.toFixed(1)} kW`],
        }))}
        tiles={pickTiles(settings)}
        theme={jar.get("theme")?.value === "light" ? "light" : "dark"}
      />
    </div>
  );
}
