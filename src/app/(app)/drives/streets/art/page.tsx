import Link from "next/link";
import { cookies } from "next/headers";
import { Card } from "@/components/kit/card";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { mapArtLooks, type MapArtLook } from "@/components/map/map-style";
import { PageHeader } from "@/components/page-header";
import { offsetDay } from "@/lib/timeline";
import { localDay, localParts } from "@/server/drive-data";
import { getDailyKm, getSettings, sNum, today } from "@/server/journal-data";
import { pickTiles } from "@/server/map-tiles";
import { getRouteLibrary } from "@/server/route-library";
import { getGlassPanes } from "@/server/stained-glass";
import { visitedPlaces } from "@/server/streets";
import { AtlasMap, RouteAtlas } from "./atlas";
import { StainedGlass } from "./glass";

const labels: Record<MapArtLook, string> = {
  engraved: "Engraved", watercolour: "Watercolour", blueprint: "Blueprint", orbit: "Night from orbit", woodblock: "Woodblock", milled: "Milled map",
};
const control = "inline-flex min-h-11 items-center rounded-xl border px-3 text-champagne";

export default async function ArtPage({ searchParams }: { searchParams: Promise<{ look?: string; days?: string; place?: string }> }) {
  const [q, jar] = await Promise.all([searchParams, cookies()]);
  const mode = q.look === "metro" || q.look === "flow" || q.look === "world" || q.look === "glass" || q.look === "passport" || q.look === "sky" ? q.look : mapArtLooks.find((look) => look === q.look) ?? "engraved";
  const demo = jar.get("demo")?.value === "1";
  const days = q.days === "7" ? 7 : q.days === "30" ? 30 : 90;
  let body = <p>Map details are hidden in Demo.</p>;
  if (!demo) {
    try {
      if (mode === "metro" || mode === "flow") {
        const from = offsetDay(today(), -days + 1);
        const groups = (await getRouteLibrary()).flatMap((group) => {
          const runs = group.runs.filter((run) => localDay(run.drive.start) >= from);
          if (runs.length < 2) return [];
          const minutes = runs.reduce((sum, run) => sum + run.drive.minutes, 0);
          const speed = minutes > 0 ? runs.reduce((sum, run) => sum + run.drive.km, 0) * 60 / minutes : null;
          const cells = runs[0].cells;
          const step = Math.max(1, Math.floor(cells.length / 55));
          if (cells.length < 2) return [];
          return [{ id: group.id, name: group.name, runs: runs.length, points: mode === "metro" ? cells : cells.filter((_, i) => i % step === 0 || i === cells.length - 1), speed }];
        }).sort((a, b) => b.runs - a.runs).slice(0, 12);
        body = <><nav aria-label="Route period" className="flex flex-wrap gap-2">{[7, 30, 90].map((n) => <Link className={control} key={n} aria-current={days === n ? "page" : undefined} href={`/drives/streets/art?look=${mode}&days=${n}`}>{n} days</Link>)}</nav>
          <RouteAtlas key={`${mode}-${days}`} mode={mode} routes={groups} />
          <p className="text-sm text-text-2">Up to 12 repeated routes. The drawing simplifies each recorded trail to its first passage through each cell.</p></>;
      } else if (mode === "passport" || mode === "sky") {
        const places = await visitedPlaces();
        if (mode === "passport") {
          const shown = q.place ? places.filter((place) => place.name.split(",")[0] === q.place) : places;
          body = <DiscreetPanel><Card title="Passport stamps" subtitle="First recorded arrival at each named destination">
            {q.place && <Link className={control} href="/drives/streets/art?look=passport">All stamps</Link>}
            {shown.length ? <ol className="mt-2 grid gap-2 sm:grid-cols-2">{shown.map((place) => <li key={place.name} className="min-w-0 rounded-xl border-2 border-dashed p-3 [overflow-wrap:anywhere]">
              <Link className="inline-flex min-h-11 items-center font-semibold text-champagne underline" href={`/drives/places?place=${encodeURIComponent(place.name.split(",")[0])}`}>{place.name}</Link>
              <p className="text-sm text-text-2">{place.first} · {place.visits} recorded {place.visits === 1 ? "arrival" : "arrivals"}</p>
            </li>)}</ol> : <p>No named arrivals match this view yet.</p>}
          </Card></DiscreetPanel>;
        } else {
          const settings = await getSettings();
          const lat = sNum(settings, "home_lat"), lon = sNum(settings, "home_lon");
          if (lat == null || lon == null) {
            body = <Card title="Constellation sky"><p>Set a home location to plot destinations by bearing and distance.</p></Card>;
          } else {
            const groups = (await getRouteLibrary()).slice(0, 16);
            const stars = places.slice().sort((a, b) => b.visits - a.visits).slice(0, 60).map((place) => ({
              ...place, x: (place.at[0] - lon) * Math.cos(lat * Math.PI / 180), y: place.at[1] - lat,
            }));
            const distance = Math.max(0.001, ...stars.map((p) => Math.hypot(p.x, p.y)));
            const byName = new Map(stars.map((p) => [p.name, p]));
            const scale = 140 / distance;
            body = <DiscreetPanel><Card title="Constellation sky" subtitle="Up to 60 frequently visited destinations, plotted around Home">
              <svg viewBox="0 0 340 340" className="mx-auto w-full max-w-xl rounded-2xl bg-[#0a101f]" role="img" aria-label="Destination stars with north at the top">
                <circle cx="170" cy="170" r="140" stroke="#526181" fill="none" />
                {groups.map((group) => {
                  const a = byName.get(group.seed.drive.from ?? ""), b = byName.get(group.seed.drive.to ?? "");
                  return a && b ? <line key={group.id} x1={170 + a.x * scale} y1={170 - a.y * scale} x2={170 + b.x * scale} y2={170 - b.y * scale} stroke="#647f9a" /> : null;
                })}
                {stars.map((p) => <circle key={p.name} cx={170 + p.x * scale} cy={170 - p.y * scale} r={Math.min(5, 1.3 + Math.sqrt(p.visits) / 2)} fill="#ffe0a9"><title>{p.name}</title></circle>)}
                <circle cx="170" cy="170" r="2.5" fill="#e3ebff" />
              </svg>
              <details><summary className="min-h-11 cursor-pointer py-2">List the stars</summary><ul className="grid gap-1">{stars.map((p) => <li className="[overflow-wrap:anywhere]" key={p.name}>{p.name} · {p.visits} arrivals</li>)}</ul></details>
            </Card></DiscreetPanel>;
          }
        }
      } else if (mode === "world") {
        const daily = await getDailyKm();
        const total = daily.reduce((sum, d) => sum + d.recorded + d.unrecorded, 0);
        const earth = total / 40075;
        body = <DiscreetPanel><Card title="Around the world">
          <svg className="mx-auto w-full max-w-96 text-text-2" viewBox="0 0 300 200" role="img" aria-label="Globe with progress around the equator">
            <ellipse cx="150" cy="100" rx="132" ry="86" fill="none" stroke="currentColor" />
            {[36, 78, 112].map((rx) => <ellipse key={rx} cx="150" cy="100" rx={rx} ry="86" fill="none" stroke="currentColor" opacity=".35" />)}
            {[38, 61].map((ry) => <ellipse key={ry} cx="150" cy="100" rx="132" ry={ry} fill="none" stroke="currentColor" opacity=".35" />)}
            <path d="M18 100H282" stroke="currentColor" opacity=".35" pathLength="1" />
            <path d="M18 100H282" stroke="var(--champagne)" strokeWidth="3" pathLength="1" strokeDasharray={`${Math.min(1, earth)} 1`} />
          </svg>
          <p>{total > 0 ? `${Math.round(total).toLocaleString("en-CA")} km · ${earth.toFixed(2)} times around Earth · ${(total / 384400 * 100).toFixed(1)}% of the way to the Moon` : "No distance recorded yet."}</p>
          <p className="text-sm text-text-2">Uses recorded distance plus estimated odometer gaps. The globe compares distance rather than drawing a geographical route.</p>
        </Card></DiscreetPanel>;
      } else if (mode === "glass") {
        const panes = await getGlassPanes();
        body = <Card title="Stained-glass city" subtitle="Brighter panes have more recorded arrivals">
          {panes.length ? <DiscreetPanel><StainedGlass panes={panes} hour={localParts(new Date()).hour} /></DiscreetPanel>
            : <p className="text-sm text-text-2">Neighbourhood names are unavailable in the local street tiles.</p>}
        </Card>;
      } else {
        const settings = await getSettings();
        body = <AtlasMap key={mode} look={mode} theme={jar.get("theme")?.value === "light" ? "light" : "dark"} tiles={pickTiles(settings) === "none" ? "none" : "local"} />;
      }
    } catch {
      body = <p>The local artwork data is unavailable.</p>;
    }
  }
  return <div className="grid gap-4">
    <PageHeader title="Map as art" actions={<Link className={control} href="/drives/streets">Your streets</Link>} />
    <nav aria-label="Map artwork" className="flex flex-wrap gap-2">
      {[...mapArtLooks.map((look) => [look, labels[look]]), ["metro", "Metro"], ["flow", "Flow"], ["glass", "Stained glass"], ["passport", "Passport"], ["sky", "Constellations"], ["world", "Around the world"]].map(([look, label]) =>
        <Link key={look} href={`/drives/streets/art?look=${look}`} aria-current={mode === look ? "page" : undefined} className={control}>{label}</Link>)}
    </nav>
    {body}
  </div>;
}
