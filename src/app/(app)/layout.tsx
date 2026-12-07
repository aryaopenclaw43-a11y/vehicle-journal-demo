import { TouchLayer } from "./_components/touch-layer";
import { BadgeSync } from "./_components/badge-sync";
import { KeyMap } from "./_components/key-map";
import { CardFocus } from "./_components/card-focus";
import { CardWeather } from "./_components/card-weather";
import { WorldApplier, WorldProvider } from "./_components/world-applier";
import type { ReactNode } from "react";

import { cookies } from "next/headers";

import { OfflineBanner } from "@/components/live/feed-status";
import { LiveProvider } from "@/components/live/live-provider";
import { AmbientBackdrop } from "@/components/motion/ambient-backdrop";
import { DemoMode } from "@/components/motion/demo-mode";
import { OfflineWorker } from "@/components/motion/offline-worker";
import { PointerFx } from "@/components/motion/pointer-fx";
import { PullToRefresh } from "@/components/motion/pull-to-refresh";
import { SceneBackdrop } from "@/components/motion/scene-backdrop";
import { SkyLayer } from "@/components/motion/sky-layer";
import { getAlerts } from "@/server/alerts";
import { getSettings, sBool, sStr, today } from "@/server/journal-data";
import { pendingMilestone } from "@/server/milestones";
import { questionInfo } from "@/server/questions/registry";
import { getSceneAppearance } from "@/server/scene-appearance";
import { countUntagged } from "@/server/sessions";

import { AppSidebar } from "./_components/app-sidebar";
import { MilestoneCard } from "./_components/milestone-card";
import { Tour } from "./_components/tour";
import { TabBar } from "./_components/tab-bar";
import { QuickDock } from "./_components/quick-dock";
import { ShowTheBones } from "./_components/show-the-bones";
import { savingPerKm } from "@/server/capsule";
import { placeNamesForDemo } from "@/server/demo";
import { openShiftStart } from "@/server/shift";
import { NEWEST_ID } from "@/lib/whats-new";
import { PanoramaGate } from "./_components/panorama-gate";
import { TopBar } from "./_components/top-bar";
import { GlobalTouch } from "./_components/global-touch";
import { LateDim } from "./_components/late-dim";
import { SoundPalette } from "./_components/sound-palette";
import { TabTitle } from "./_components/tab-title";
import { TravelNav } from "./_components/travel-nav";
import { RewindData } from "./_components/rewind-data";
import { validDay } from "@/lib/timeline";
import { TimeRail } from "./_components/time-rail";
import { SideBySide } from "./_components/side-by-side";
import { SeasonalTabIcon } from "./_components/seasonal-tab-icon";
import { HouseRules } from "./_components/house-rules";
import { getEraTimeline } from "@/server/eras";
import { skyFor } from "@/lib/scenes";

// Counts for the little amber dots. A database hiccup must never break the whole shell.
async function badges() {
  try {
    const [alerts, settings] = await Promise.all([getAlerts(), getSettings()]);
    const untagged = !sBool(settings, "alert_untagged", true) ? 0 : await countUntagged(sStr(settings, "uber_start_date", "2030-01-01"));
    return { alerts: alerts.length, untagged, tourSeen: settings.tour_seen === true, newStuff: settings.whats_new_seen !== NEWEST_ID };
  } catch {
    return { alerts: 0, untagged: 0, tourSeen: true, newStuff: false };
  }
}

export default async function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const jar = await cookies();
  const date = today();
  const rewindCookie = jar.get("journal-rewind")?.value;
  const rewind = rewindCookie && validDay(rewindCookie) && rewindCookie < date && jar.get("demo")?.value !== "1" ? rewindCookie : undefined;
  const timeline = jar.get("journal-time-rail")?.value === "on" && jar.get("demo")?.value !== "1" ? await getEraTimeline().catch(() => null) : null;
  const ghost = jar.get("journal-ghost-period")?.value === "on";
  const phoneMotion = jar.get("scene-phone-motion")?.value === "on";
  const demoPlaces = jar.get("demo")?.value === "1" ? await placeNamesForDemo().catch(() => []) : [];
  const [{ scene, code }, { alerts, untagged, tourSeen, newStuff }, milestone, saving, shiftSince, preferences] = await Promise.all([
    getSceneAppearance(jar.get("scene")?.value),
    badges(),
    pendingMilestone().catch(() => null),
    savingPerKm(),
    openShiftStart(),
    getSettings().catch(() => null),
  ]);

  const homeView = typeof preferences?.home_start_page === "string" ? preferences.home_start_page : "today";

  return (
    <WorldProvider cookie={jar.get("journal-world")?.value}>
    <LiveProvider>
      <HouseRules rain={code == null ? null : skyFor(code) === "rain"} forecastDay={date} enabled={!rewind && jar.get("demo")?.value !== "1"}>
      <SceneBackdrop scene={scene} phoneMotion={phoneMotion} />
      <AmbientBackdrop />
      <SkyLayer code={code} photoScene={!!scene} />
      <PointerFx />
      <DemoMode places={demoPlaces} />
      <OfflineWorker />
      <TravelNav />
      <SoundPalette />
      <GlobalTouch />
      <TouchLayer rain={code != null && skyFor(code) === "rain"} />
      <WorldApplier />
      <KeyMap />
      <ShowTheBones />
      <CardFocus />
      <BadgeSync alerts={alerts} />
      <SeasonalTabIcon />
      <LateDim />
      <TabTitle carName="Model 3" />
      <PullToRefresh />
      <div className="flex min-h-dvh w-full">
        <AppSidebar alerts={alerts} untagged={untagged} newStuff={newStuff} homeView={homeView} />
        <main className="relative flex min-w-0 flex-1 flex-col overflow-x-clip">
          <TopBar homeView={homeView} today={date} rewind={rewind} ghost={ghost} questions={questionInfo()} savingPerKm={saving} shiftSince={shiftSince} />
          <p className="border-b border-separator px-4 py-2 text-sm text-text-2 md:px-8">Fictional vehicle journal · all included records are samples</p>
          <PanoramaGate />
          {!rewind && <CardWeather code={code} />}
          {!rewind && <OfflineBanner />}
          <TimeRail timeline={timeline} today={date} rewind={rewind}>
            <SideBySide>
              <div className="page-enter mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 pb-[var(--tab-space)] md:px-8 md:pt-7 md:pb-16 lg:pr-16">{rewind ? <RewindData day={rewind} /> : children}</div>
            </SideBySide>
          </TimeRail>
        </main>
        <QuickDock homeView={homeView} />
        <TabBar alerts={alerts} untagged={untagged} homeView={homeView} />
        <Tour seen={tourSeen} />
        {milestone && tourSeen && !rewind && <MilestoneCard m={milestone} />}
      </div>
      </HouseRules>
    </LiveProvider>
    </WorldProvider>
  );
}
