"use client";

import { useId, useState } from "react";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Btn, Disclosure } from "@/components/kit";
import { PictureStrip } from "@/components/views/picture-strip";
import { useFeed } from "@/components/live/feed-status";
import { ClipLayer } from "@/components/views/clip-layer";
import { CarLightFilm } from "@/components/views/car-light-film";
import { cn } from "@/lib/cn";
import type { Kind } from "@/lib/guardian";
import { motionAllowed, useMotionAllowed } from "@/lib/motion-pref";
import { DetailDrawer } from "@/components/views/detail-drawer";
import { HotspotLayer } from "@/components/views/hotspot-layer";
import { type Car, useCar } from "@/components/views/use-car";
import type { CarSnapshot } from "@/server/snapshot";

import { ATLAS, ATLAS_BRAKES } from "./atlas";
import { CUTOUTS } from "./cutouts";
import { PartDetails, PartIllustration } from "./part-details";
import { ExplodedPicture, PICTURE_HEIGHT as H, PICTURE_WIDTH as W } from "./exploded-picture";
import { extraPictures } from "./extra-pictures";
import { facts } from "./facts";
import { AnatomyRoom } from "./room";
import { PARTS, type Part, partById, SYSTEMS } from "./parts";

// Generated close-ups (R2-3c to R2-3e) for the parts that have one, keyed by the part id without its side suffix.
// Parts that open into smaller parts (cut-outs made from the sub-part pictures), and the short clips that exist for a part.
const INSIDE: Record<string, [string, string][]> = {
  "battery-pack": [["battery-pack-cell-array", "Cell array"], ["battery-pack-cell", "A cell"], ["battery-pack-busbar", "Busbar"], ["battery-pack-cooling-plate", "Cooling plate"]],
  "drive-unit": [["drive-unit-rotor", "Rotor"], ["drive-unit-stator", "Stator"], ["drive-unit-inverter", "Inverter"], ["drive-unit-gearbox", "Gearbox"]],
  "heat-pump": [["heat-pump-compressor", "Compressor"], ["heat-pump-valve-manifold", "Valve manifold"], ["radiator", "Radiator"], ["coolant-manifold", "Coolant manifold"]],
  "seats-front": [["seat-front-frame", "Frame"], ["seat-front-foam", "Foam"], ["seat-front-cover", "Cover"]],
  "wheel-fl": [["tire-fl", "Tire"]], "wheel-fr": [["tire-fr", "Tire"]], "wheel-rl": [["tire-rl", "Tire"]], "wheel-rr": [["tire-rr", "Tire"]],
  "brake-fl": [["brake-disc-fl", "Disc"], ["brake-caliper-fl", "Caliper"]], "brake-fr": [["brake-disc-fr", "Disc"], ["brake-caliper-fr", "Caliper"]],
  "brake-rl": [["brake-disc-rl", "Disc"], ["brake-caliper-rl", "Caliper"]], "brake-rr": [["brake-disc-rr", "Disc"], ["brake-caliper-rr", "Caliper"]],
  "suspension-front": [["axle-front", "Front axle and subframe"], ["steering-rack", "Steering rack"]], "suspension-rear": [["axle-rear", "Rear axle"]],
  dashboard: [["screen", "Screen"], ["steering-wheel", "Steering wheel"], ["center-console", "Console"]],
};
const PART_CLIPS = new Set(["wheel-fl", "wheel-fr", "wheel-rr", "brake-fl", "battery-pack", "heat-pump", "coolant-lines", "hv-cables", "wiring", "door-fl", "door-rl"]);
const CLOSEUP: Record<string, string> = { wheel: "wheel", headlight: "headlight", taillight: "taillight" };
const NONE = "The car does not report this.";
const ATLAS_CLIPS: Record<string, string> = {
  heart: "/views/anatomy/clips/v18-high-voltage-flow-1280.mp4",
  lungs: "/views/anatomy/clips/v19-coolant-flow-1280.mp4",
  feet: "/views/anatomy/clips/v20-wheels-turn-1280.mp4",
};
const FADE = "transition-opacity duration-[480ms] motion-reduce:transition-none [[data-motion=off]_&]:transition-none";
const temperature = (n: number | null) => n == null ? "not reported" : `${Math.round(n)} °C`.replace("-", "−");

function summary(id: string, car: Car, snapshot: CarSnapshot, live: boolean) {
  switch (id) {
    case "skin": return [
      snapshot.saved.odometer == null ? "Odometer unavailable." : `Saved odometer ${Math.round(snapshot.saved.odometer).toLocaleString("en-CA")} km.`,
      snapshot.wash?.last ? `Last wash ${snapshot.wash.daysSince} days ago.` : "No wash recorded.",
    ];
    case "skeleton": return [`Front and rear suspension. Suspension wear: ${NONE}`];
    case "heart": return [
      car.battery == null ? "Charge unavailable." : `${Math.round(car.battery)}% charged${live && car.live ? "" : " (saved)"}${car.range == null ? "" : ` · ${Math.round(car.range)} km of range`}.`,
      live && car.charging ? `Charging${car.kw == null ? "" : ` at ${Math.round(car.kw)} kW`}.` : "The high-voltage pack sits under the floor.",
    ];
    case "muscles": return [snapshot.today ? `${Math.round(snapshot.today.km)} km driven today.` : "Today’s distance is unavailable.", `Motor temperature and wear: ${NONE}`];
    case "lungs": return [`Cabin ${temperature(car.inside)} · Outside ${temperature(car.outside)}${live ? "" : " (saved)"}.`, `Coolant temperature: ${NONE}`];
    case "nerves": return ["The computer runs the car’s software. The camera positions in this illustration are approximate."];
    default: return [snapshot.tireOn ? `Mounted set: ${snapshot.tireOn}.` : "No mounted tire set recorded.", "Select a wheel for its tire pressure."];
  }
}

/**
 * Anatomy view: individual illustrations and matching hit targets, grouped into systems. The same part IDs also open the illustrated details.
 */
export function AnatomyView({ snapshot, notices }: { snapshot: CarSnapshot; notices: Kind[] | null }) {
  const live = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !live });
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const inside = sp.get("in") === "1";
  const go = (on: boolean) => {
    const next = new URLSearchParams(sp.toString());
    if (on) next.set("in", "1");
    else next.delete("in");
    router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const [exploded, setExploded] = useState(true);
  const [playExplode, setPlayExplode] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [system, setSystem] = useState<string | null>(null);
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const dimMask = useId();
  const layer = exploded ? ATLAS.find((x) => x.id === system) : undefined;
  const layerVisible = layer != null && loadedImage === layer.id;
  const atlasClip = layerVisible && (layer.id !== "heart" || (live && (car.charging || car.driving))) ? ATLAS_CLIPS[layer.id] : undefined;
  const part = sel ? partById(sel) : null;
  const shown = layer ? PARTS.filter((p) => layer.parts.includes(p.id)) : PARTS;
  const motion = useMotionAllowed();
  const f = part ? facts(part, car, snapshot) : null;

  const selectSystem = (id: string | null) => {
    setSystem(id);
    setSel(null);
    setPlayExplode(false);
    setExploded(true);
  };

  if (inside) return <AnatomyRoom snapshot={snapshot} onExit={() => go(false)} />;
  const cutaways = part ? extraPictures(part.id, "cutaway") : [];
  const components = part ? extraPictures(part.id, "component") : [];

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={() => go(true)}>Step inside (3D)</Btn>
        <fieldset aria-label="Assembled or exploded" className="min-w-0 flex gap-0.5 rounded-xl border bg-surface-1 p-0.5">
          {[true, false].map((x) => (
            <button key={String(x)} type="button" aria-pressed={exploded === x} onClick={() => {
              if (exploded === x) return;
              setPlayExplode(x && motionAllowed());
              setExploded(x);
              setSystem(null);
              setSel(null);
            }} className={cn("press min-h-11 rounded-lg px-3 text-sm font-semibold", exploded === x && "bg-champagne text-on-accent")}>
              {x ? "Exploded" : "Assembled"}
            </button>
          ))}
        </fieldset>
      </div>

      <div className="grid gap-3 lg:grid-cols-[10rem_minmax(0,1fr)] lg:items-start">
        <fieldset aria-label="Show a system" className="min-w-0 flex flex-wrap gap-1.5 lg:flex-col">
          <button type="button" aria-pressed={exploded && system == null} onClick={() => selectSystem(null)} className={cn("press min-h-11 rounded-lg border px-3 text-left text-sm", exploded && system == null && "border-champagne text-champagne")}>All parts</button>
          {ATLAS.map((x) => (
            <button key={x.id} type="button" aria-pressed={layer?.id === x.id} onClick={() => selectSystem(x.id)} className={cn("press min-h-11 rounded-lg border px-3 text-left text-sm", layer?.id === x.id && "border-champagne text-champagne")}>{x.label}</button>
          ))}
        </fieldset>
        <div className="relative mx-auto w-full overflow-hidden rounded-[28px] border bg-black [&:fullscreen]:mx-auto [&:fullscreen]:h-screen [&:fullscreen]:w-auto [&:fullscreen]:max-w-full [&:fullscreen]:rounded-none [&:fullscreen]:border-0" style={{ aspectRatio: `${W} / ${H}` }}>
          <ClipLayer poster="/views/anatomy/n1-1344.webp" smallPoster="/views/anatomy/n1-720.webp" alt={exploded ? "" : "The assembled car"} className={cn(FADE, exploded && "opacity-0")} />
          {exploded && <ExplodedPicture dim={layerVisible} />}
          {exploded && playExplode && motion ? (
            <ClipLayer poster="/views/anatomy/n2-1344.webp" smallPoster="/views/anatomy/n2-720.webp" alt="" clip="/views/anatomy/clips/v01-explode-1280.mp4" playback="once" onEnded={() => setPlayExplode(false)} />
          ) : null}
          {layer ? (
            <ClipLayer key={layer.id} poster={`/views/anatomy/${layer.image}-1344.webp`} smallPoster={`/views/anatomy/${layer.image}-720.webp`} sizes="(max-width: 768px) 100vw, 960px" alt={layerVisible ? layer.alt : ""} clip={atlasClip} onPosterLoad={() => setLoadedImage(layer.id)} onPosterError={() => setLoadedImage(null)} className={cn("mix-blend-screen", FADE, !layerVisible && "opacity-0")} />
          ) : null}
          {layer?.id === "heart" ? (
            <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 size-full">
              <path d="M1251 278 Q1225 474 943 495 T763 607" fill="none" stroke="#e9984d" strokeWidth="4" strokeDasharray="6 8" opacity={live && car.charging ? 0.9 : 0.26} className={live && car.charging ? "flow-dash" : undefined} />
              <path d="M768 607 Q825 545 927 554 T1082 552" fill="none" stroke="#e9984d" strokeWidth="4" strokeDasharray="6 8" opacity={live && car.driving ? 0.9 : 0.26} className={live && car.driving ? "flow-dash" : undefined} />
            </svg>
          ) : null}
          {layer && !layerVisible ? (
            <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 size-full">
              <defs>
                <mask id={dimMask} maskUnits="userSpaceOnUse" width={W} height={H}>
                  <rect width={W} height={H} fill="white" />
                  {shown.map((p) => <path d={p.d} key={p.id} fill={p.stroke ? "none" : "black"} stroke="black" strokeWidth={p.stroke ?? 4} />)}
                </mask>
              </defs>
              <rect width={W} height={H} fill="black" opacity="0.65" mask={`url(#${dimMask})`} />
              {shown.map((p) => <path d={p.d} key={p.id} fill={p.stroke ? "none" : "#d8c29d22"} stroke="#d8c29d" strokeWidth="3" />)}
            </svg>
          ) : null}
          {exploded ? (
            <HotspotLayer width={W} height={H} spots={shown.map((p) => layerVisible && layer?.id === "feet" && ATLAS_BRAKES[p.id] ? { ...p, d: ATLAS_BRAKES[p.id] ?? p.d } : p)} selected={sel} onSelect={setSel} />
          ) : (
            ATLAS.map((x, i) => (
              <button key={x.id} type="button" aria-label={`Open ${x.label}`} onClick={() => selectSystem(x.id)} style={{ left: `${x.pin[0]}%`, top: `${x.pin[1]}%` }} className="press absolute hidden size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/55 bg-black/75 text-sm font-bold text-white focus-visible:ring-2 focus-visible:ring-champagne sm:grid">{i + 1}</button>
            ))
          )}
          <DetailDrawer open={!!part} onOpenChange={(o) => !o && setSel(null)} title={part?.label ?? ""}>
            {part && f && (
              <>
                <p className="t-footnote text-text-3">{SYSTEMS.find((x) => x.id === part.system)?.label}{part.approx ? " · the outline is approximate" : ""}</p>
                {PART_CLIPS.has(part.id) && motion ? (
                  <figure className="mt-3 overflow-hidden rounded-2xl border bg-black">
                    {/* biome-ignore lint/a11y/useMediaCaption: a silent generated loop, no speech */}
                    <video src={`/views/anatomy/parts-clips/${part.id}-720.mp4`} poster={`/views/anatomy/parts/${part.id}.webp`} autoPlay muted loop playsInline aria-label={`A short loop of the ${part.label.toLowerCase()}`} className="mx-auto max-h-56 w-full object-contain" />
                    <figcaption className="t-footnote px-3 py-2 text-center text-text-3">A short generated loop. An illustration, not a recording.</figcaption>
                  </figure>
                ) : CUTOUTS.has(part.id) ? (
                  <PartIllustration id={part.id} label={part.label} />
                ) : CLOSEUP[part.id.replace(/-(l|r|fl|fr|rl|rr)$/, "")] ? (
                  <div className="mt-3">
                    <PictureStrip pictures={[{ src: `/views/car/closeups/${CLOSEUP[part.id.replace(/-(l|r|fl|fr|rl|rr)$/, "")]}`, alt: `A close view of the ${part.label.toLowerCase()}`, caption: "A generated close-up of the same kind of part on a Highland. An illustration, not your own part." }]} />
                  </div>
                ) : null}
                <PartDetails id={part.id} />
                {part.id.startsWith("headlight-") || part.id.startsWith("taillight-") ? (
                  <div className="mt-3"><CarLightFilm key={part.id} rear={part.id.startsWith("taillight-")} /></div>
                ) : null}
                {INSIDE[part.id]?.some(([id]) => CUTOUTS.has(id)) ? (
                  <div className="mt-3">
                    <p className="t-footnote text-text-3">Inside it</p>
                    <ul className="mt-1 grid grid-cols-2 gap-2">
                      {INSIDE[part.id].filter(([id]) => CUTOUTS.has(id)).map(([id, name]) => (
                        <li key={id} className="rounded-xl border bg-surface-2 p-2 text-center">
                          {/* biome-ignore lint/performance/noImgElement: local transparent cut-out */}
                          <img src={`/views/anatomy/parts/${id}.webp`} alt={name} loading="lazy" decoding="async" className="mx-auto h-20 w-full object-contain" />
                          <span className="t-footnote text-text-2">{name}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {cutaways.length > 0 && (
                  <Disclosure label="Cutaway">
                    <PictureStrip pictures={cutaways} />
                  </Disclosure>
                )}
                {components.length > 0 && (
                  <Disclosure label="On its own">
                    <PictureStrip pictures={components} />
                  </Disclosure>
                )}
                {f.lines.map((l) => <p key={l} className="t-subhead mt-2 text-text-2">{l}</p>)}
                {f.href && <Btn asChild variant="primary" className="mt-3"><Link href={f.href}>{f.hrefLabel}</Link></Btn>}
              </>
            )}
          </DetailDrawer>
        </div>
      </div>

      <Disclosure label={`All ${PARTS.length} parts as a list`}>
        {SYSTEMS.map((sy) => (
          <div key={sy.id} className="mt-2">
            <p className="t-footnote font-semibold text-text-2">{sy.label}</p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {PARTS.filter((p) => p.system === sy.id).map((p) => (
                <li key={p.id}><button type="button" onClick={() => { setExploded(true); setPlayExplode(false); if (!layer?.parts.includes(p.id)) setSystem(null); setSel(p.id); }} className="press min-h-11 w-full rounded-lg px-3 text-left t-subhead hover:bg-surface-2">{p.label}</button></li>
              ))}
            </ul>
          </div>
        ))}
      </Disclosure>
      {layer ? (
        <section aria-label={`${layer.label} summary`} className="rounded-2xl border bg-surface-1 p-4">
          <h2 className="t-headline">{layer.label}</h2>
          {summary(layer.id, car, snapshot, live).map((line) => <p className="t-subhead text-text-2" key={line}>{line}</p>)}
          <Btn asChild className="mt-2"><Link href={layer.href}>{layer.link}</Link></Btn>
        </section>
      ) : null}
      <fieldset aria-label="System vital signs" className="min-w-0 flex flex-wrap gap-1.5">
        {ATLAS.map((x) => {
          const warning = notices?.some((kind) => x.notices.includes(kind));
          const status = warning ? "Guardian notice" : notices == null ? "Guardian status unavailable" : "No active Guardian notice";
          return (
            <button key={x.id} type="button" aria-label={`${x.label}: ${status}`} aria-pressed={layer?.id === x.id} title={status} onClick={() => selectSystem(x.id)} className="press flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm aria-pressed:border-champagne">
              <span aria-hidden="true" className={cn("size-2 rounded-full", warning ? "bg-warn motion-safe:animate-pulse [[data-motion=off]_&]:animate-none" : notices == null ? "bg-text-3" : "bg-good")} />{x.label}
            </button>
          );
        })}
      </fieldset>

    </div>
  );
}
