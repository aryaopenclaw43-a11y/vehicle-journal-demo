"use client";

import { useEffect, useState } from "react";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { Btn, Disclosure } from "@/components/kit";
import { useFeed } from "@/components/live/feed-status";
import { useLiveValue } from "@/components/live/live-provider";
import { ClipLayer } from "@/components/views/clip-layer";
import { DepthPicture } from "@/components/views/depth-picture";
import { DetailDrawer } from "@/components/views/detail-drawer";
import { HotspotLayer } from "@/components/views/hotspot-layer";
import { IllustrationClip } from "@/components/views/illustration-clip";
import { PictureStrip } from "@/components/views/picture-strip";
import { useCar } from "@/components/views/use-car";
import { useClipCue, useDuskEvent } from "@/components/views/use-clip-cue";
import { WeatherPicture } from "@/components/views/weather-picture";
import { WindowSky } from "@/components/views/window-sky";
import { type DoorPosition, GROWTH_CLIPS, readyClip, streetTransition } from "@/lib/clip-source";
import { cn } from "@/lib/cn";
import { money } from "@/lib/format";
import { useDiscreet, useGarageFull, useHideAmounts, useMotionAllowed } from "@/lib/motion-pref";
import { skyFor } from "@/lib/scenes";
import type { CarSnapshot } from "@/server/snapshot";

import { isDay } from "../light";
import { roomTime, type roomClock } from "@/lib/demo-clock";
import { garageText } from "./objects";
import { MedalShelf } from "./medal-shelf";
import { growth, STAGES, weeksToNext } from "./stages";
import { garageTargets, type Id, SPOT_NODES, SPOTS } from "./targets";

import { EXTRA_PICTURES } from "./extra-pictures";

const W = 1344;
const H = 752;
const garageClip = (name: string) => `/views/garage/clips/${name}-1280.mp4`;
// Inset panes leave the bevel and centre mullion from G1/G2 visible.
const WINDOW_GLASS = "M343 103 H654 V154 H343 Z M666 103 H943 V154 H666 Z";
/**
 * The Garage: Home as your own room. A generated photograph with hand-traced shapes; each object opens the page it stands for
 * and says one true thing about it. The room shows the same numbers as every other view (the shared snapshot).
 */
export function GarageScene({ snapshot, day: initialDay, code, clock, paidPct = null, monthsElapsed = null }: { snapshot: CarSnapshot; day: boolean; code: number | null; clock: ReturnType<typeof roomClock>; paidPct?: number | null; monthsElapsed?: number | null }) {
  const full = useGarageFull();
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const g = growth(paidPct, full || discreet || hide);
  const weeks = weeksToNext(g.pct, monthsElapsed, g.next);
  const chalked = new Set<Id>(g.ghost.flatMap((n) => SPOT_NODES[n] ?? []));
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const since = useLiveValue("since");
  const motion = useMotionAllowed();
  const light = useSearchParams().get("light");
  const [sel, setSel] = useState<Id | null>(null);
  const [door, setDoor] = useState<DoorPosition>("open");
  const [streetCue, setStreetCue] = useState<{ clip: string | undefined; day: boolean; position: DoorPosition; run: number }>();
  const [entryAtNight] = useState(!initialDay);
  const [ambient, setAmbient] = useState("sweep");
  const [time, setTime] = useState(clock.now);
  useEffect(() => {
    const timer = window.setInterval(() => setTime(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const { hour } = roomTime(time, clock);
  const day = isDay(hour, light);
  const dusk = useDuskEvent(day);
  const [previousDusk, setPreviousDusk] = useState(dusk);
  if (previousDusk !== dusk) {
    setPreviousDusk(dusk);
    if (dusk > 0 && door === "closed") {
      setStreetCue({ clip: readyClip("clips-garage-door", "CD5-dusk-lamps-wake"), day, position: door, run: (streetCue?.run ?? 0) + 1 });
    }
  }
  const weather = code == null ? "cloud" : skyFor(code);
  const cue = useClipCue(
    dusk > 0 && { clip: garageClip("v10-garage-day-to-night"), playback: "once", event: `dusk-${dusk}` },
    !day && entryAtNight && { clip: garageClip("v06-enter-garage"), playback: "once" },
    !day && car.charging && { clip: garageClip("v07-charging-light"), playback: "once", event: `charge-${since ?? "active"}` },
    !day && sel === "medals" && { clip: garageClip("v21-medals-gleam") },
    !day && sel === "map" && !discreet && { clip: garageClip("v22-map-table-routes") },
    day && (weather === "clear" || code === 2) && { clip: garageClip("v14-sunbeam-and-dust"), playback: "once" },
    !day && { clip: garageClip(ambient === "sweep" ? "v03-light-sweep" : "v09-garage-dust-flicker") },
  );
  const s = snapshot;
  const spot = SPOTS.find((x) => x.id === sel) ?? null;
  const cash = (n: number) => (hide || discreet ? "$•••" : money(n, false));
  const temp = car.outside == null ? "not reported" : `${Math.round(car.outside)} °C`.replace("-", "−");

  const t = sel ? garageText(sel, { s, car, reachable, discreet, cash, temp, weather }) : null;
  const still = `/views/garage/${day ? "g2-day" : "g1-night"}`;
  // The picture itself grows (night and day sets): one generated still per stage (GG0 to GG7), with a chalk outline of the next thing for the first three stages.
  const built = g.earned.length;
  const chalkNo = !g.full && built <= 2 ? built + 1 : null;
  const sky = day ? "day-" : "";
  const grown = !g.full ? (chalkNo ? `/views/garage/grows/${sky}chalk-${chalkNo}` : `/views/garage/grows/${sky}stage-${built}`) : null;
  const nightStage = !day && grown ? built : null;
  const [growthPlayback, setGrowthPlayback] = useState({ stage: nightStage, playing: false, run: 0 });
  if (growthPlayback.stage !== nightStage) {
    const adjacent = motion && growthPlayback.stage != null && nightStage === growthPlayback.stage + 1;
    setGrowthPlayback({ stage: nightStage, playing: adjacent, run: adjacent ? 1 : 0 });
  }
  const growthName = nightStage ? GROWTH_CLIPS[nightStage - 1] : undefined;
  const growthClip = growthName ? readyClip("clips-garage-grows", growthName) : undefined;
  const transitioning = motion && growthPlayback.playing && !!growthClip;
  const growthStill = (transitioning || (growthClip && growthPlayback.run > 0)) && !day
    ? `/views/garage/grows/stage-${built}`
    : grown;
  const phoneStill = growthStill && (day || !growthStill.includes("/chalk-")) ? `${growthStill}-phone` : undefined;
  const streetStill = `/views/garage/street/street-${(day ? 3 : 0) + (door === "closed" ? 1 : door === "half" ? 2 : 3)}`;
  const activeStreet = streetCue?.day === day && streetCue.position === door ? streetCue : undefined;
  const changeDoor = (position: DoorPosition) => {
    if (door === position) return;
    setStreetCue({ clip: streetTransition(day, door, position), day, position, run: (streetCue?.run ?? 0) + 1 });
    setDoor(position);
  };

  const hotspots = garageTargets(grown != null, g.hidden, transitioning);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-3">
      {phoneStill ? (
        <figure className="overflow-hidden rounded-[28px] border bg-black md:hidden">
          {/* biome-ignore lint/performance/noImgElement: same-origin responsive artwork with a portrait composition */}
          <img
            alt={`Illustration of the garage ${day ? "by day" : "at night"}`}
            src={`${phoneStill}-540.webp`}
            srcSet={`${phoneStill}-540.webp 540w, ${phoneStill}-1080.webp 1080w`}
            sizes="(max-width: 767px) 100vw, 1px"
            width={540}
            height={960}
            className="mx-auto max-h-[58svh] w-full object-cover object-[50%_54%]"
          />
        </figure>
      ) : null}
      <div className="relative">
      <DepthPicture><div className={cn("relative w-full overflow-hidden rounded-[28px] border bg-black", phoneStill && "hidden md:block")} style={{ aspectRatio: `${W} / ${H}` }}>
        {growthStill ? (
          <ClipLayer poster={`${growthStill}-1920.webp`} smallPoster={`${growthStill}-960.webp`} alt={`Garage illustration ${day ? "by day" : "at night"} with ${built} of ${STAGES.length} stages built`} clip={growthPlayback.playing ? growthClip : undefined} playback="once" run={String(growthPlayback.run)} onEnded={() => setGrowthPlayback({ ...growthPlayback, playing: false })} />
        ) : (
          <ClipLayer poster={`${still}-1344.webp`} smallPoster={`${still}-720.webp`} alt={`Your garage ${day ? "by day" : "at night"}`} {...cue} />
        )}
        {!grown && (cue.playback !== "once" || !motion) ? <WindowSky weather={weather} day={day} dusk={!light && hour === 18} glass={WINDOW_GLASS} width={W} height={H} /> : null}
        {(!motion || grown != null || cue.clip == null) && <WeatherPicture weather={weather} day={day} frost={car.outside != null && car.outside < -15} fog={code === 45 || code === 48} dawn={!light && hour === 7} dusk={!light && hour === 18} glass={WINDOW_GLASS} room="garage" />}
        {car.charging ? (
          <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 size-full">
            <defs>
              <filter id="charger-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="14" /></filter>
            </defs>
            <path d={garageTargets(grown != null, g.hidden).find((x) => x.id === "charger")?.d} fill="rgba(70,255,150,0.55)" filter="url(#charger-glow)" className={motion ? "animate-pulse" : undefined} />
          </svg>
        ) : null}
        {!transitioning && <HotspotLayer width={W} height={H} spots={hotspots} selected={sel} onSelect={(id) => setSel(id as Id)} />}
      </div></DepthPicture>
        <DetailDrawer open={!!spot} onOpenChange={(o) => !o && setSel(null)} title={spot?.label ?? ""} side={sel === "map" || sel === "charger" ? "left" : "right"}>
          {t && (
            <>
              {t.lines.map((l) => (
                <p key={l} className="t-subhead mt-2 text-text-2">{l}</p>
              ))}
              <Btn asChild variant="primary" className="mt-3"><Link href={t.href}>{t.label}</Link></Btn>
            </>
          )}
          {sel === "medals" ? <MedalShelf /> : null}
        </DetailDrawer>
      </div>
      <Disclosure label="Garage details as a list">
        <ul className="grid gap-1 sm:grid-cols-2">
          {SPOTS.map(({ id, label }) => <li key={id}><button type="button" onClick={() => setSel(id)} className="press t-subhead min-h-11 w-full rounded-lg px-3 text-left hover:bg-surface-2">{label}</button></li>)}
        </ul>
      </Disclosure>
      {growthClip ? (
        <button type="button" disabled={!motion} onClick={() => setGrowthPlayback({ stage: nightStage, playing: true, run: growthPlayback.run + 1 })} className="press min-h-11 justify-self-start rounded-full border px-3 text-sm disabled:opacity-50">
          {motion ? (growthPlayback.run ? "Replay this stage" : "Play this stage") : "Motion is off"}
        </button>
      ) : null}
      {!day && !grown && motion ? (
        <fieldset aria-label="Garage ambience" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={ambient === "sweep"} onClick={() => setAmbient("sweep")} className="press min-h-11 rounded-full border px-3 text-sm aria-pressed:border-champagne">Light sweep</button>
          <button type="button" aria-pressed={ambient === "dust"} onClick={() => setAmbient("dust")} className="press min-h-11 rounded-full border px-3 text-sm aria-pressed:border-champagne">Dust and flicker</button>
        </fieldset>
      ) : null}
      {!g.full && g.next ? (
        <p className="text-sm text-text-2">
          {Math.round(g.pct ?? 0)}% paid off. Next, at {g.next.at}%: {g.next.label.toLowerCase()}. {weeks !== null && `About ${weeks} ${weeks === 1 ? "week" : "weeks"} at your pace so far. `}{chalkNo && chalked.size && growthStill === grown ? "Its place is marked in chalk." : ""} Step inside to see the room in 3D.
        </p>
      ) : null}
      <Disclosure label="The garage from the street">
        <fieldset aria-label="Garage door position" className="mb-2 flex flex-wrap gap-2">
          {(["closed", "half", "open"] as const).map((d) => (
            <button key={d} type="button" aria-pressed={door === d} onClick={() => changeDoor(d)} className="press min-h-11 rounded-full border px-3 text-sm capitalize aria-pressed:border-champagne">{d === "half" ? "Half open" : d}</button>
          ))}
        </fieldset>
        <IllustrationClip key={`${streetStill}:${activeStreet?.run ?? 0}`} poster={`${streetStill}-1920.webp`} smallPoster={`${streetStill}-960.webp`} alt={`The illustrated house front with the garage door ${door === "half" ? "half open" : door}`} clip={activeStreet?.clip} auto label="street transition" caption="A generated illustration of the street and garage door." />
      </Disclosure>
      <Disclosure label="Garage films">
        <div className="grid gap-4 md:grid-cols-2">
          <IllustrationClip poster="/views/garage/grows/stage-7-1920.webp" smallPoster="/views/garage/grows/stage-7-960.webp" alt="Illustration of the completed garage" clip={readyClip("reels", "reel-e-garage-grows")} label="the garage growing" caption="The seven illustrated stages of the garage." />
          <IllustrationClip poster="/views/garage/street/street-1-1920.webp" smallPoster="/views/garage/street/street-1-960.webp" alt="Illustration of the house front at night" clip={readyClip("reels", "reel-g-house-day-to-night")} label="day to night" caption="An illustrated day-to-night street sequence." />
        </div>
      </Disclosure>
      <Disclosure label="More views of the garage">
        <PictureStrip pictures={EXTRA_PICTURES} />
      </Disclosure>
    </div>
  );
}
