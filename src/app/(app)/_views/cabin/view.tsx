"use client";

import { useEffect, useId, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Btn, Disclosure } from "@/components/kit";
import { PictureStrip } from "@/components/views/picture-strip";
import { useFeed } from "@/components/live/feed-status";
import { useLive } from "@/components/live/live-provider";
import { ClipLayer } from "@/components/views/clip-layer";
import { type Car, useCar } from "@/components/views/use-car";
import { DetailDrawer } from "@/components/views/detail-drawer";
import { type Hotspot, HotspotLayer } from "@/components/views/hotspot-layer";
import { IllustrationClip } from "@/components/views/illustration-clip";
import { useClipCue, useDuskEvent } from "@/components/views/use-clip-cue";
import { WeatherPicture } from "@/components/views/weather-picture";
import { WindowSky } from "@/components/views/window-sky";
import { stateLabel } from "@/lib/car";
import { readyClip } from "@/lib/clip-source";
import { money } from "@/lib/format";
import { useDiscreet, useHideAmounts, useMotionAllowed } from "@/lib/motion-pref";
import { photoScenes, skyFor } from "@/lib/scenes";
import type { CarSnapshot } from "@/server/snapshot";

import { roomTime } from "@/lib/demo-clock";
import styles from "./cabin-motion.module.css";
import { ChargeHistory, useChargePoints } from "./charge-history";
import type { CabinDetails } from "./data";
import { AMBIENT_PATH, SPOTS, type SpotId } from "./hotspots";
import { cabinDaylight } from "./lighting";
import { CabinRoom } from "./room";
import { Windshield } from "./windshield";

import { EXTRA_PICTURES } from "./extra-pictures";

const W = 1344;
const H = 752;
// Follow the glass around the mirror, centre screen and upper edge of the wheel.
const SKY_GLASS = "M110 56 Q141 43 560 45 L565 79 Q555 85 570 127 Q573 140 668 140 Q769 141 782 130 L793 83 L782 47 Q1150 41 1233 55 L1084 285 Q1068 306 1030 307 L850 303 L850 287 L538 287 L538 301 L449 302 Q406 250 340 249 Q274 244 226 292 Z";
const cabinClip = (name: string) => `/views/cabin/clips/${name}-1280.mp4`;
const AMBIENT_FILMS = {
  amber: { label: "Amber lighting", name: "V38-amber-pulse" },
  blue: { label: "Blue lighting", name: "V39-blue-breath" },
  vents: { label: "Climate vents", name: "V41-warm-vent-shimmer" },
  shadows: { label: "Branch shadows", name: "V44-branch-shadows" },
} as const;
type AmbientFilm = keyof typeof AMBIENT_FILMS;
const MOBILE_DETAILS: { id: SpotId; label: string }[] = [
  { id: "mirror", label: "Mirror" }, { id: "visor", label: "Visor" }, { id: "glovebox", label: "Glovebox" },
  { id: "door", label: "Pocket" }, { id: "seats", label: "Seats" },
];
const spots: Hotspot[] = SPOTS.map(({ id, label, d, stroke }) => ({ id, label, d, stroke }));
const pct = (x: number, y: number) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });
const box = (x: number, y: number, w: number, h: number) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` });

/** The colour of the ambient strip says what the car is doing. All of it is real state. */
function ambient(c: Car, needsAttention: boolean) {
  if (needsAttention) return { color: "#f0b24a", note: "Amber: something needs attention", pulse: false };
  if (c.charging) return { color: "#5fcf8a", note: "Green, slowly breathing: charging", pulse: true };
  if (c.driving) return { color: "#d8c29d", note: "Champagne: driving", pulse: false };
  if (c.state === "asleep" || c.state == null) return { color: "#5a7fb5", note: "Dim blue: asleep or not reporting", pulse: false };
  return { color: "#f2efe8", note: "Soft white: parked", pulse: false };
}

const cash = (hidden: boolean, n: number) => (hidden ? "$•••" : money(n, false));

/**
 * Cabin view: sit in the car. A generated photograph of a black Highland interior, with traced shapes over it and real text on
 * top. Nothing here is a chart: each detail sits where it would be in the car, and tapping it opens the page it belongs to.
 */
export function CabinView({ snapshot, alerts, details, light }: { snapshot: CarSnapshot; alerts: number; details: CabinDetails; light?: string }) {
  const feed = useFeed();
  const reachable = feed.kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const { snap } = useLive();
  const hide = useHideAmounts();
  const discreet = useDiscreet();
  const hidden = hide || discreet;
  const motion = useMotionAllowed();
  const stripClip = useId();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const inside = sp.get("in") === "1";
  const go3d = (on: boolean) => {
    const next = new URLSearchParams(sp.toString());
    if (on) next.set("in", "1");
    else next.delete("in");
    router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const [sel, setSel] = useState<SpotId | null>(null);
  const [wiperRun, setWiperRun] = useState(0);
  const [lightFilm, setLightFilm] = useState<AmbientFilm | null>(null);
  const [time, setTime] = useState(details.clock.now);
  useEffect(() => {
    const interval = window.setInterval(() => setTime(Date.now()), 15_000);
    return () => window.clearInterval(interval);
  }, []);

  const glass = sp.get("glass"); // ?glass=sky shows the sky even while parked
  const daylight = cabinDaylight(time, light);
  const dusk = useDuskEvent(daylight === 1);
  const [nightEntry] = useState(daylight === 0);
  const stillDaylight = dusk && motion && !car.driving ? 0 : daylight;
  const day = stillDaylight >= 0.5;
  const forecast = details.code == null ? "cloud" : skyFor(details.code);
  const raining = forecast === "rain";
  const snowing = forecast === "snow";
  const night = stillDaylight === 0;
  const cue = useClipCue(
    !car.driving && dusk > 0 && { clip: cabinClip("v11-cabin-day-to-night"), playback: "once", event: `dusk-${dusk}` },
    !car.driving && night && nightEntry && { clip: cabinClip("v05-enter-cabin"), playback: "once" },
    night && car.charging && { clip: cabinClip("v12-cabin-charging-breathe"), playback: "once", event: `charge-${snap?.values.since?.value ?? "active"}` },
    !car.driving && night && raining && { clip: readyClip("clips-car", "V34-wipers-sweep"), playback: "once", event: `wipers-${wiperRun}` },
    !car.driving && night && raining && { clip: cabinClip("v08-rain-on-glass") },
    !car.driving && night && snowing && { clip: cabinClip("v15-snow-outside"), playback: "once" },
    !car.driving && daylight === 1 && (forecast === "clear" || details.code === 2) && { clip: cabinClip("v13-sun-across-dash"), playback: "once" },
    !car.driving && daylight === 0 && !raining && !snowing && { clip: cabinClip("v02-light-sweep") },
  );
  const photoPlaying = motion && !!cue.clip;
  const reportedState = snap?.connected ? snap.values.state?.value : undefined;
  const since = Date.parse(snap?.values.since?.value ?? "");
  const parkedLongEnough = (car.state === "online" || reportedState === "asleep") && time - since >= 30 * 60_000;
  const snowEdge = snowing && parkedLongEnough;
  const frost = car.outside != null && car.outside < -15;
  const scene = car.driving && !discreet
    ? details.scene ?? photoScenes.find((x) => x.id === (day ? "golden-hour" : "night-city"))?.still.large ?? null
    : null;
  const amb = ambient(car, alerts > 0);
  const s = snapshot;
  const spotTitle = SPOTS.find((x) => x.id === sel)?.label ?? (sel === "visor" ? "Sun visor" : "");
  const temp = (n: number | null) => (n == null ? "–" : `${Math.round(n)} °C`.replace("-", "−"));
  const { hour: clockHour, label: clockLabel } = roomTime(time, details.clock);
  const showTomorrow = clockHour >= 17 || clockHour < 4;
  const speed = car.driving && car.speed != null ? `${Math.round(car.speed)} km/h` : null;
  const liveState = car.charging && car.kw != null ? `Charging ${Math.round(car.kw)} kW` : stateLabel(car.state ?? undefined);
  const screenState = reachable ? liveState : feed.kind === "connecting" ? "Connecting" : "Saved data";
  const climate = reachable ? snap?.values.is_climate_on?.value : undefined;
  const documentDue = !discreet && s.doc && s.doc.left != null && s.doc.left <= 30 ? { title: s.doc.title, days: s.doc.left } : null;
  const chargePoints = useChargePoints(details.chargePoints, car.charging ? snap?.values.since?.value ?? "charging" : null, Date.parse(snap?.values.charger_power?.at ?? ""), car.kw);
  const chargeHistory = chargePoints.length >= 2 ? <ChargeHistory points={chargePoints} motion={motion} /> : null;
  const coldOrCharging = car.charging || (car.outside != null && car.outside < 0);
  const defaultFilm: AmbientFilm = car.climateOn ? "vents" : coldOrCharging ? "blue" : day ? "shadows" : "amber";
  const film = AMBIENT_FILMS[lightFilm ?? defaultFilm];

  const body = (id: SpotId) => {
    switch (id) {
      case "windshield":
        return (<><p className="t-subhead text-text-2">{forecast === "rain" ? "The daily forecast calls for rain." : forecast === "snow" ? "The daily forecast calls for snow." : "The glass follows the sun in Demo region."} {frost ? "Outside temperature is below −15 °C." : ""}</p><p className="t-subhead text-text-2">{car.range == null ? "Range unavailable" : `${Math.round(car.range)} km of range`} · Outside {temp(car.outside)} · {clockLabel}</p><Btn asChild variant="primary" className="mt-3"><Link href="/winter">Weather and winter range</Link></Btn></>);
      case "screen":
        return (<><p className="t-subhead text-text-2">{screenState}. {car.battery == null ? "No battery reading." : `${Math.round(car.battery)}%${car.range == null ? "" : ` · ${Math.round(car.range)} km`}.`} {s.today ? `${Math.round(s.today.km)} km driven today.` : "Today’s distance is unavailable."}</p>{chargeHistory}{night ? <div className="mt-3"><IllustrationClip poster="/views/cabin/k1-night-1344.webp" smallPoster="/views/cabin/k1-night-720.webp" alt="Cabin illustration at night" clip={readyClip("clips-cabin", "V40b-screen-wakes")} label="screen wake" caption="An illustrated screen wake." auto /></div> : null}<Btn asChild variant="primary" className="mt-3"><Link href={car.charging ? "/charging" : "/?view=map"}>{car.charging ? "Open Charging" : "Open the Map view"}</Link></Btn></>);
      case "ambient":
        return (<><p className="t-subhead text-text-2">{amb.note}.</p><Btn asChild variant="primary" className="mt-3"><Link href="/?view=board">{alerts > 0 ? `See what needs attention (${alerts})` : "Open the Board"}</Link></Btn></>);
      case "cluster":
        return (<><p className="t-subhead text-text-2">{speed ? `${speed}. ` : ""}{car.battery == null ? "No battery reading." : `Battery ${Math.round(car.battery)}%${car.live ? "" : `, saved value${car.savedAt ? ` from ${car.savedAt}` : ""}`}.`}</p><Btn asChild variant="primary" className="mt-3"><Link href="/battery">Battery health</Link></Btn></>);
      case "mirror":
        return (<><p className="t-subhead text-text-2">{s.lookBack.drives > 0 ? `One month ago, ${s.lookBack.day}: ${s.lookBack.drives} ${s.lookBack.drives === 1 ? "drive" : "drives"}, ${Math.round(s.lookBack.km)} km.` : `One month ago, ${s.lookBack.day}: the car did not drive.`}</p><Btn asChild variant="primary" className="mt-3"><Link href={`/?day=${s.lookBack.day}`}>Open that day in the Time Machine</Link></Btn></>);
      case "phone":
        return (<><p className="t-subhead text-text-2">{s.week.goal ? `This week ${cash(hidden, s.week.earned)} of ${cash(hidden, s.week.goal)}.` : `This week ${cash(hidden, s.week.earned)}. No weekly goal is set.`}{s.lastEarning ? ` Last entry ${cash(hidden, s.lastEarning.amount)}.` : ""}</p><div className="mt-3 flex flex-wrap gap-2"><Btn asChild variant="primary"><Link href="/trips/shift">Start a shift</Link></Btn><Btn asChild><Link href="/trips/earnings">Earnings</Link></Btn></div></>);
      case "glovebox":
        return (<><p className="t-subhead text-text-2">{discreet ? "Document details are hidden." : documentDue ? `${documentDue.title} runs out in ${documentDue.days} ${documentDue.days === 1 ? "day" : "days"}.` : "Nothing in the glovebox is close to running out."}</p><Btn asChild variant="primary" className="mt-3"><Link href="/car/glovebox">Open the Glovebox</Link></Btn></>);
      case "door":
        return (<><p className="t-subhead text-text-2">{car.doorOpen == null ? "Door state is unavailable." : car.doorOpen ? "The car reports an open door." : "All doors are closed."}</p><p className="t-subhead text-text-2">{s.wash?.last ? `The last wash was ${s.wash.daysSince} ${s.wash.daysSince === 1 ? "day" : "days"} ago.` : "No wash is logged yet."}</p><Btn asChild variant="primary" className="mt-3"><Link href="/car/care">Open the care log</Link></Btn></>);
      case "seats":
        return (<><p className="t-subhead text-text-2">Cabin {temp(car.inside)}, outside {temp(car.outside)}{reachable ? "" : " (saved)"}. {climate == null ? "Climate status is unavailable." : car.climateOn ? "Climate is on." : "Climate is off."}</p><Btn asChild variant="primary" className="mt-3"><Link href="/winter">Winter</Link></Btn></>);
      case "visor":
        return showTomorrow ? <Btn asChild variant="primary"><Link href="/?view=board&tomorrow=1">Tomorrow’s departure board</Link></Btn> : <p className="t-subhead text-text-2">The departure board is available from 5 p.m. to 4 a.m.</p>;
    }
  };

  if (inside) {
    return (
      <CabinRoom
        ambient={amb}
        daylight={stillDaylight}
        weather={forecast}
        parked={!car.driving && glass !== "sky"}
        screen={{ big: car.battery == null ? "–" : `${Math.round(car.battery)}%`, line1: screenState, line2: car.range == null ? "Range unavailable" : `${Math.round(car.range)} km of range`, line3: s.today ? `Today ${Math.round(s.today.km)} km` : undefined }}
        cluster={speed ?? `${car.battery == null ? "–" : Math.round(car.battery)}% · ${car.range != null ? Math.round(car.range) : "–"} km`}
        selected={sel}
        onPick={setSel}
        onExit={() => go3d(false)}
        drawer={
          <DetailDrawer open={sel != null} onOpenChange={(o) => !o && setSel(null)} title={spotTitle}>
            {sel && body(sel)}
          </DetailDrawer>
        }
      />
    );
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-3">
      <div><Btn onClick={() => go3d(true)}>Sit inside (3D)</Btn></div>
      <div className="relative w-full overflow-hidden rounded-[28px] border bg-black" style={{ aspectRatio: `${W} / ${H}` }}>
        <ClipLayer poster="/views/cabin/k1-night-1344.webp" smallPoster="/views/cabin/k1-night-720.webp" alt={day ? "" : "The inside of the car from the driver's seat, by night"} {...(night ? cue : {})} />
        {stillDaylight > 0 ? (
          <ClipLayer poster="/views/cabin/k2-day-1344.webp" smallPoster="/views/cabin/k2-day-720.webp" alt={day ? "The inside of the car from the driver's seat, by day" : ""} className={motion ? "transition-opacity duration-[15000ms] ease-linear" : undefined} style={{ opacity: stillDaylight }} {...(!night ? cue : {})} />
        ) : null}
        {!scene && !photoPlaying ? <WindowSky weather={forecast} day={daylight === 1} dusk={daylight > 0 && daylight < 1} glass={SKY_GLASS} width={W} height={H} /> : null}
        <Windshield width={W} height={H} daylight={stillDaylight} scene={photoPlaying ? null : scene} raining={raining && !photoPlaying} snowEdge={snowEdge} frost={frost} motion={motion} />
        {!photoPlaying && <WeatherPicture weather={forecast} day={day} frost={frost} fog={details.code === 45 || details.code === 48} dawn={!light && clockHour === 7} dusk={!light && clockHour === 18} glass={SKY_GLASS} room="cabin" />}
        <div aria-hidden="true" className="pointer-events-none absolute rounded-full" style={{ ...box(410, 265, 565, 325), background: `radial-gradient(ellipse, ${amb.color}33, transparent 68%)`, opacity: 1 - daylight }} />

        {/* Ambient light strip: its colour is the car's state. */}
        <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 size-full">
          <path d={AMBIENT_PATH} fill="none" stroke={amb.color} strokeWidth="5" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 8px ${amb.color})`, animation: motion && amb.pulse ? "breathe 3.2s ease-in-out infinite" : undefined }} opacity={0.75} />
          {motion ? (
            <>
              <defs>
                <clipPath id={stripClip}>
                  <rect width="540" height={H} />
                  <rect x="840" width={W - 840} height={H} />
                </clipPath>
              </defs>
              {/* Connect the traced segments for continuous timing, then hide the gap behind the screen. */}
              <g clipPath={`url(#${stripClip})`}>
                <path d={AMBIENT_PATH.replace(" M840", " L840")} pathLength={100} fill="none" stroke={amb.color} strokeWidth="10" strokeLinecap="round" className={styles.ambientSweep} style={{ filter: `drop-shadow(0 0 12px ${amb.color})` }} />
              </g>
            </>
          ) : null}
        </svg>

        {/* Head-up line low on the glass */}
        <p className={`pointer-events-none absolute text-center text-[8px] font-medium tracking-wide sm:text-xs ${day && (!scene || photoPlaying) ? "text-black/75" : "text-white/90"}`} style={box(250, 262, 800, 30)}>
          {car.range != null ? `${Math.round(car.range)} km` : "– km"} · {temp(car.outside)} · {clockLabel}
        </p>

        {/* The active charging curve replaces today's distance on the centre screen. */}
        <div className="pointer-events-none absolute grid place-items-center text-center text-white" style={box(545, 295, 290, 175)}>
          <div>
            <p className="text-base font-semibold figure sm:t-title-2">{car.battery == null ? "–" : `${Math.round(car.battery)}%`}</p>
            <p className="text-[8px] text-white/80 sm:t-footnote">{screenState}</p>
            {chargeHistory ?? (s.today ? <p className="text-[8px] text-white/65 sm:t-footnote">Today {Math.round(s.today.km)} km</p> : null)}
          </div>
        </div>

        {/* Behind the wheel: a small cluster */}
        <p className="pointer-events-none absolute grid place-items-center text-center text-[7px] font-semibold text-white/90 sm:text-xs" style={box(285, 338, 150, 34)}>{speed ?? `${car.battery == null ? "–" : Math.round(car.battery)}% · ${car.range != null ? Math.round(car.range) : "–"} km`}</p>

        {/* Phone pad: this week's earnings */}
        <p className="pointer-events-none absolute grid place-items-center text-center text-[11px] font-medium text-white/80 sm:text-xs" style={box(600, 520, 160, 70)}>{s.week.goal ? `${cash(hidden, s.week.earned)} / ${cash(hidden, s.week.goal)}` : cash(hidden, s.week.earned)}</p>

        {/* Glovebox light when a document is close to running out */}
        {documentDue ? <span aria-hidden className="pointer-events-none absolute rounded-full bg-champagne/60 blur-md" style={{ ...pct(900, 505), width: "5%", height: "1.6%" }} /> : null}

        {/* Seats glow while the climate is on */}
        {car.climateOn ? [60, 825].map((x) => <span key={x} aria-hidden className="pointer-events-none absolute rounded-[40%] bg-orange-400/30 blur-xl" style={box(x, 660, 450, 90)} />) : null}
        {car.doorOpen ? <span aria-hidden className="pointer-events-none absolute rounded-full bg-orange-400/45 blur-md" style={box(18, 440, 94, 230)} /> : null}

        <HotspotLayer width={W} height={H} spots={spots} selected={sel} onSelect={(id) => setSel(id as SpotId)} />

        <DetailDrawer open={sel != null} onOpenChange={(o) => !o && setSel(null)} title={spotTitle}>
          {sel && body(sel)}
        </DetailDrawer>
      </div>
      <fieldset aria-label="Cabin controls" className="min-w-0 flex flex-wrap gap-1.5 sm:hidden">
        {MOBILE_DETAILS.map(({ id, label }) => (
          <button key={id} type="button" onClick={() => setSel(id)} className="press min-h-11 rounded-full border bg-surface-1 px-2.5 text-sm">{label}</button>
        ))}
        <button type="button" onClick={() => setSel("screen")} className="press min-h-11 w-full rounded-xl border bg-surface-1 px-3 text-left text-sm font-semibold">Centre screen · {screenState}</button>
      </fieldset>
      <Disclosure label="Cabin details as a list">
        <ul className="grid gap-1 sm:grid-cols-2">
          {[...SPOTS, { id: "visor" as const, label: "Sun visor" }].map(({ id, label }) => (
            <li key={id}><button type="button" onClick={() => setSel(id)} className="press t-subhead min-h-11 w-full rounded-lg px-3 text-left hover:bg-surface-2">{label}</button></li>
          ))}
        </ul>
      </Disclosure>
      {!car.driving && night && raining ? (
        <button type="button" disabled={!motion} onClick={() => setWiperRun((run) => run + 1)} className="press min-h-11 justify-self-start rounded-full border px-3 text-sm disabled:opacity-50">Replay the wipers</button>
      ) : null}
      <Disclosure label="More views of the cabin">
        <div className="mb-4 grid gap-4 md:grid-cols-2">
          <IllustrationClip poster="/views/cabin/more/driver-seat-side-1920.webp" smallPoster="/views/cabin/more/driver-seat-side-960.webp" alt="Illustration of the driver's seat from the side" clip={readyClip("clips-cabin", "V42-seat-pan")} label="the seat pan" caption="An illustrated introduction to the cabin gallery." auto />
          <IllustrationClip poster="/views/cabin/more/rear-bench-1920.webp" smallPoster="/views/cabin/more/rear-bench-960.webp" alt="Illustration of the rear bench" clip={day ? readyClip("clips-cabin", "V43-roof-clouds") : undefined} label="roof clouds" caption="The rear bench and glass roof are illustrated." />
        </div>
        <div className="mb-4 grid gap-2">
          <fieldset aria-label="Cabin ambient lighting" className="flex flex-wrap gap-2">
            {(Object.keys(AMBIENT_FILMS) as AmbientFilm[]).map((id) => (
              <button key={id} type="button" aria-pressed={(lightFilm ?? defaultFilm) === id} onClick={() => setLightFilm(id)} className="press min-h-11 rounded-full border px-3 text-sm aria-pressed:border-champagne">{AMBIENT_FILMS[id].label}</button>
            ))}
          </fieldset>
          <IllustrationClip key={film.name} poster="/views/cabin/more/passenger-dash-1920.webp" smallPoster="/views/cabin/more/passenger-dash-960.webp" alt="Illustrated dashboard from the passenger seat" clip={readyClip("clips-cabin", film.name)} label={film.label.toLowerCase()} caption="An illustration of the passenger dashboard." auto={film === AMBIENT_FILMS.vents && Boolean(car.climateOn)} />
        </div>
        <PictureStrip
          pictures={[
            ...EXTRA_PICTURES,
            { src: "/views/cabin/more/door-pocket", alt: "A close view of the door pocket", caption: "The door pocket. A generated illustration." },
          ]}
        />
      </Disclosure>
    </div>
  );
}
