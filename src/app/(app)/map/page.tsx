import type { Metadata } from "next";
import { cookies } from "next/headers";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { WorkspacePanel } from "../_components/workspace-panel";
import { PageHeader } from "@/components/page-header";
import { getOpenTrip, getPlace } from "@/server/home";
import { pickTiles } from "@/server/map-tiles";
import { getSettings } from "@/server/journal-data";

import { FullMap } from "../_components/live-map";
import { LastYearGhostNote } from "../_components/last-year-ghost";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Map" };

export default async function MapPage() {
  const [place, trip, settings, jar] = await Promise.all([getPlace(), getOpenTrip().catch(() => null), getSettings(), cookies()]);
  const tiles = pickTiles(settings);
  const theme = jar.get("theme")?.value === "light" ? "light" : "dark";
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Map" />
      <DiscreetPanel>
        <WorkspacePanel id="live-map" title="Live position" suspendEffects>
          <FullMap place={place} openTrip={trip} tiles={tiles} theme={theme} />
        </WorkspacePanel>
        <LastYearGhostNote />
      </DiscreetPanel>
    </div>
  );
}
