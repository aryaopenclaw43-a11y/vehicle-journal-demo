import { WorkspacePanel } from "../_components/workspace-panel";
import { cookies } from "next/headers";

import { skyFor } from "@/lib/scenes";
import { getDailyForecast, getPlace } from "@/server/home";
import { firstPositionDay } from "@/server/eras";
import { today } from "@/server/journal-data";
import { getAstroData, getFlightReplay, getWindData } from "@/server/view-extras";
import { getSettings } from "@/server/journal-data";
import { pickTiles } from "@/server/map-tiles";
import { getAlerts } from "@/server/alerts";
import { getGuardian } from "@/server/guardian";
import { getPitWallData } from "@/server/pit-wall";
import { getThermalHistory } from "@/server/thermal";
import { getAllDrives, getRecords } from "@/server/drive-data";
import { getCharges } from "@/server/journal-data";
import { sNum } from "@/server/journal-data";
import { visitedPlaces } from "@/server/streets";
import { currentFigures, figures } from "@/server/figures/registry";
import { figureSparklines } from "@/server/figures/store";
import { getCarSnapshot } from "@/server/snapshot";
import { getStory } from "@/server/story-life";
import { getYearLandscape } from "@/server/year-landscape";

import { VIEWS, type ViewName } from "./registry";
import { AnatomyView } from "./anatomy/view";
import { getCabinDetails } from "./cabin/data";
import { CabinView } from "./cabin/view";
import { GarageView } from "./garage/view";
import { isDay } from "./light";
import { PitWallView } from "./pit-wall/view";
import { FrontPageView } from "./front-page/view";
import { ModelKitView } from "./modelkit/view";
import { WipeView } from "./wipe/view";
import { SnowGlobeView } from "./snowglobe/view";
import { SeatPicker } from "./seat-picker/view";
import { BigNumberView } from "./big-number/view";
import { SentenceView } from "./sentence/view";
import { DayDial } from "./day-dial/view";
import { Blanket, TreeRings } from "./drive-art/view";
import { Snowflakes } from "./drive-art/more";
import { YearLandscape } from "./drive-art/year-landscape";
import { OrbitView } from "./orbit/view";
import { AmplifierView } from "./amplifier/view";
import { AstroClock } from "./astroclock/view";
import { FlightDeck } from "./flightdeck/view";
import { GarageUnlocks } from "./garage/unlocks";
import { GlassRoof } from "./glassroof/view";
import { WindTunnel } from "./windtunnel/view";
import { FlipDotView } from "./flip-dots/view";
import { ZenGarden } from "./zen/view";
import { TerminalView } from "./terminal/view";
import { WatchFaceView } from "./watch-face/view";
import { StoryView } from "./story/view";
import { ThermalView } from "./thermal/view";

/** Draws one of the new views from the shared snapshot. The existing Map and Board are drawn by the Home page itself. */
export async function ViewHost({ name, light, landscapeYear }: { name: Exclude<ViewName, "map" | "board">; light?: string; landscapeYear?: string }) {
  const [snapshot, alerts, notices, cabin, pit, thermal] = await Promise.all([
    getCarSnapshot(),
    name === "cabin" ? getAlerts().then((a) => a.length).catch(() => 0) : 0,
    name === "anatomy" ? getGuardian().then((g) => g.active.filter((r) => !r.dismissed && g.enabled[r.notice.kind]).map((r) => r.notice.kind)).catch(() => null) : null,
    name === "cabin" ? getCabinDetails() : null,
    name === "pitwall" ? getPitWallData() : null,
    name === "thermal" ? getThermalHistory().catch(() => null) : null,
  ]);
  const globe =
    name === "snowglobe"
      ? await Promise.all([getPlace().catch(() => null), getDailyForecast().catch(() => null), getSettings().catch(() => null), cookies()])
      : null;
  const front =
    name === "frontpage"
      ? await Promise.all([getDailyForecast().catch(() => null), firstPositionDay().catch(() => null), getRecords().then((records) => records.find((row) => row.label === "Most km in a day") ?? null).catch(() => null)])
      : null;
  const story = name === "story" ? await getStory((await cookies()).get("demo")?.value !== "1").catch(() => null) : null;
  const orbit =
    name === "orbit"
      ? await Promise.all([visitedPlaces().catch(() => []), getSettings().catch(() => null), getAllDrives().catch(() => []), getCharges().catch(() => [])]).then(([places, settings, allDrives, charges]) => {
          const lat0 = settings ? sNum(settings, "home_lat") : null;
          const lon0 = settings ? sNum(settings, "home_lon") : null;
          if (lat0 == null || lon0 == null) return null;
          // Per-place arrival counts for each lens, from the same drives and charges the other pages use.
          const month = today().slice(0, 7);
          const key = (to: string | null) => (to ?? "Unknown place");
          const counts = new Map<string, { month: number; uber: number; family: number; charging: number }>();
          const bump = (name: string, f: "month" | "uber" | "family" | "charging") => {
            const c = counts.get(name) ?? { month: 0, uber: 0, family: 0, charging: 0 };
            c[f] += 1;
            counts.set(name, c);
          };
          for (const d of allDrives) {
            const name = key(d.to);
            const day = d.start.toLocaleDateString("en-CA", { timeZone: "UTC" });
            if (day.startsWith(month)) bump(name, "month");
            if (d.tag === "uber") bump(name, "uber");
            if (d.tag === "family") bump(name, "family");
          }
          for (const c of charges) if (c.place) bump(c.place, "charging");
          const recent = allDrives
            .filter((d) => d.to && Date.now() - d.end.getTime() < 5 * 86_400_000)
            .map((d) => ({ name: d.to as string, ageDays: (Date.now() - d.end.getTime()) / 86_400_000 }));
          const planets = places.map((p) => {
            const dx = (p.at[0] - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111.32;
            const dy = (p.at[1] - lat0) * 110.57;
            const c = counts.get(p.name) ?? { month: 0, uber: 0, family: 0, charging: 0 };
            // Charging place names can differ from drive destination names, so a place also counts as a charging place when its name appears in a charging place name.
            const charging = c.charging || charges.filter((x) => x.place && (p.name.includes(x.place) || x.place.includes(p.name.split(",")[0]))).length;
            return { name: p.name, visits: p.visits, first: p.first, km: Math.hypot(dx, dy), bearing: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360, lens: { all: p.visits, month: c.month, uber: c.uber, family: c.family, charging } };
          });
          return { planets, recent, home: { lat: lat0, lon: lon0 } };
        })
      : undefined;
  const seatTiles = name === "seat" ? (pickTiles(await getSettings().catch(() => null as never)) === "none" ? "none" : "local") : "none";
  const seatTheme = name === "seat" && (await cookies()).get("theme")?.value === "light" ? "light" : "dark";
  const seatDrives = name === "seat" || name === "zen" || name === "landscape" || name === "snowflakes" || name === "treerings" || name === "blanket" || name === "daydial" ? await getAllDrives().catch(() => []) : null;
  const landscape = name === "landscape" && seatDrives ? await getYearLandscape(seatDrives, landscapeYear) : null;
  const termRows =
    name === "terminal"
      ? await Promise.all([
          currentFigures(),
          (await cookies()).get("demo")?.value === "1" ? null : figureSparklines(today()).catch(() => null),
        ]).then(([values, history]) => {
          const byId = new Map(values.map(({ id, value }) => [id, value]));
          return figures.map((figure) => ({
            id: figure.id, label: figure.label, unit: figure.unit, group: figure.page, kind: figure.kind,
            value: byId.get(figure.id) ?? null,
            trend: history?.get(figure.id) ?? [],
          }));
        })
      : null;
  const astro = name === "astroclock" ? await getAstroData() : null;
  const wind = name === "windtunnel" ? await getWindData() : null;
  const roofWeather = name === "glassroof" ? await getDailyForecast().catch(() => null) : null;
  const flight = name === "flightdeck" ? await getFlightReplay().catch(() => null) : null;
  const def = VIEWS.find((v) => v.name === name);
  const day = isDay(snapshot.nowLocalHour, light);
  return (
    <div className="grid gap-3">
      <h1 className="sr-only">{def?.label ?? "View"}</h1>
      {cabin && <WorkspacePanel id="cabin-scene" title="Cabin" suspendEffects><CabinView snapshot={snapshot} alerts={alerts} details={cabin} light={light} /></WorkspacePanel>}
      {name === "anatomy" && <WorkspacePanel id="anatomy-scene" title="Anatomy · Car parts" suspendEffects><AnatomyView snapshot={snapshot} notices={notices} /></WorkspacePanel>}
      {name === "thermal" && <ThermalView snapshot={snapshot} history={thermal} />}
      {pit && <PitWallView snapshot={snapshot} data={pit} />}
      {globe && (
        <SnowGlobeView
          snapshot={snapshot}
          weather={globe[1]?.code == null ? "cloud" : skyFor(globe[1].code)}
          fallback={globe[0]?.lat != null && globe[0].lon != null ? { lat: globe[0].lat, lon: globe[0].lon, heading: globe[0].heading } : null}
          tiles={globe[2] && pickTiles(globe[2]) === "none" ? "none" : "local"}
          theme={globe[3].get("theme")?.value === "light" ? "light" : "dark"}
          today={today()}
        />
      )}
      {front && (
        <FrontPageView
          snapshot={snapshot}
          sky={front[0]?.code == null ? "cloud" : skyFor(front[0].code)}
          issue={front[1] ? Math.max(1, Math.round((Date.parse(`${today()}T12:00:00Z`) - Date.parse(`${front[1]}T12:00:00Z`)) / 86_400_000) + 1) : null}
          dateLabel={new Date(`${today()}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          day={today()}
          distanceRecord={front[2]?.day === today() && front[1] != null && front[1] !== today() ? front[2].value : null}
        />
      )}
      {name === "amplifier" && <AmplifierView snapshot={snapshot} />}
      {astro && <AstroClock snapshot={snapshot} data={astro} />}
      {wind && <WindTunnel snapshot={snapshot} data={wind} />}
      {name === "flightdeck" && <FlightDeck snapshot={snapshot} replay={flight} />}
      {name === "glassroof" && <GlassRoof snapshot={snapshot} sky={roofWeather?.code == null ? "clear" : skyFor(roofWeather.code)} />}
      {name === "wipe" && <WipeView />}
      {name === "modelkit" && <ModelKitView />}
      {name === "zen" && seatDrives && (
        <ZenGarden
          monthLabel={new Date(`${today()}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", year: "numeric" })}
          drives={seatDrives
            .filter((d) => d.start.toLocaleDateString("en-CA", { timeZone: "UTC" }).slice(0, 7) === today().slice(0, 7))
            .map((d) => ({ id: d.id, km: d.km, day: Number(d.start.toLocaleDateString("en-CA", { timeZone: "UTC" }).slice(8, 10)), hour: Number(d.start.toLocaleString("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: "UTC" })) }))}
        />
      )}
      {name === "flipdots" && <FlipDotView snapshot={snapshot} />}
      {name === "watch" && <WatchFaceView snapshot={snapshot} />}
      {termRows && <TerminalView rows={termRows} />}
      {name === "orbit" && (orbit ? <OrbitView places={orbit.planets} recent={orbit.recent} home={orbit.home} /> : <p className="t-subhead text-text-2">Set a home location in Settings to plot places by direction and distance.</p>)}
      {landscape && <YearLandscape key={landscape.year} {...landscape} />}
      {name === "snowflakes" && seatDrives && <Snowflakes drives={seatDrives} />}
      {name === "treerings" && seatDrives && <TreeRings drives={seatDrives} />}
      {name === "blanket" && seatDrives && <Blanket drives={seatDrives} />}
      {name === "daydial" && seatDrives && (
        <DayDial
          drives={seatDrives
            .filter((d) => d.start.toLocaleDateString("en-CA", { timeZone: "UTC" }) === today())
            .map((d) => {
              const m = (t: Date) => { const p = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "numeric", hourCycle: "h23", timeZone: "UTC" }).formatToParts(t); return Number(p.find((x) => x.type === "hour")?.value ?? 0) * 60 + Number(p.find((x) => x.type === "minute")?.value ?? 0); };
              return { startMin: m(d.start), endMin: m(d.end), km: d.km };
            })}
        />
      )}
      {name === "seat" && seatDrives && <SeatPicker drives={seatDrives} driving={false} todayDay={today()} live={{ snapshot, tiles: seatTiles, theme: seatTheme }} />}
      {name === "bignumber" && <BigNumberView snapshot={snapshot} />}
      {name === "sentence" && <SentenceView snapshot={snapshot} />}
      {story && <StoryView {...story} saved={snapshot.saved} />}
      {name === "garage" && <WorkspacePanel id="garage-scene" title="Garage" suspendEffects><GarageView snapshot={snapshot} day={day} /></WorkspacePanel>}
      {name === "garage" && <GarageUnlocks />}
    </div>
  );
}
