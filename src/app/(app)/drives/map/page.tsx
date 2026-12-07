import type { Metadata } from "next";
import { cookies } from "next/headers";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { getYears } from "@/server/drive-data";
import { pickTiles } from "@/server/map-tiles";
import { getSettings, sStr } from "@/server/journal-data";

import { HeatView } from "./_heat";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Heat map" };

export default async function HeatPage() {
  const [years, settings, jar] = await Promise.all([getYears(), getSettings(), cookies()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Heat map"
        info={
          <InfoButton title="Heat map">
            <p>Every drive drawn faintly on one map, so the roads you use most glow. Filter by year and by tag. The points are grouped into cells of about 100 m on the server, so the map stays quick.</p>
          </InfoButton>
        }
      />
      <HeatView years={years} tiles={pickTiles(settings)} theme={jar.get("theme")?.value === "light" ? "light" : "dark"} />
    </div>
  );
}
