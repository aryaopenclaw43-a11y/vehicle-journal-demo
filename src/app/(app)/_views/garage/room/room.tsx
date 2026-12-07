"use client";

import { SceneLoadBoundary, StagePreview, useStagePreview } from "@/components/views/stage-preview";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

import type { StageNode } from "@/components/stage3d/room-canvas";
import type { WalkTeleport } from "@/components/stage3d/walk-canvas";
import { Btn } from "@/components/kit";
import { useFeed } from "@/components/live/feed-status";
import { DetailDrawer } from "@/components/views/detail-drawer";
import { useCar } from "@/components/views/use-car";
import { money } from "@/lib/format";
import { threeAllowed } from "@/lib/three-pref";
import { useDiscreet, useGarageFull, useHideAmounts, useMotionAllowed, writeGarageFull } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

import { type GarageId, garageText } from "../objects";
import { MedalShelf } from "../medal-shelf";
import { growth, STAGES, type Stage, weeksToNext } from "../stages";

// The three.js code loads only when this room is opened (work order 9, rule 9): next/dynamic, no server rendering.
const WalkCanvas = dynamic(() => import("@/components/stage3d/walk-canvas"), { ssr: false, loading: () => <p className="p-4 text-sm text-text-2">Opening the garage...</p> });

/** The existing paid-off figure and the planned payoff date, from the Money page. */
export type Paid = { pct: number; monthsElapsed: number; endDate: string | null };

const SEEN_KEY = "garage-seen-stage";
const GUIDE_KEY = "journal.garage-guide";
const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

type Manifest = { nodes: (StageNode & { picture?: string })[] };

const hasWebGL = threeAllowed;

/**
 * The walk-in Garage, first person (work order 9). You come in through the doorway and walk around with the mouse and W A S D, like a game: click to
 * capture the mouse, Esc to let it go. Aim at something and press E (or click) to open it; stand by the driver's door and press F to get in, which opens the
 * Cabin. Every object says the same sentence as the picture Garage because both call garageText. If 3D cannot run, the page says so and the picture stays.
 */
export function GarageRoom({ snapshot, paid, weather = "cloud", onExit }: { snapshot: CarSnapshot; paid: Paid | null; weather?: "clear" | "cloud" | "rain" | "snow"; onExit: () => void }) {
  const router = useRouter();
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const hide = useHideAmounts();
  const discreet = useDiscreet();
  const motion = useMotionAllowed();
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const stagePreview = useStagePreview();
  const retryKey = stagePreview.attempt;
  const retry = () => {
    setFailed(null);
    stagePreview.retry();
  };
  const picture = "/views/garage/g1-night-720.webp";
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [intro, setIntro] = useState(true);
  const [fade, setFade] = useState(false);
  const [teleport, setTeleport] = useState<WalkTeleport>(null);
  const [introTick, setIntroTick] = useState(0);
  const [level, setLevel] = useState<"room" | "model" | "object" | "detail">("room");
  const [shot, setShot] = useState(0);
  const [keyTick, setKeyTick] = useState<{ code: string; tick: number } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [guiding, setGuiding] = useState(false);
  const guideSeen = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const full = useGarageFull();
  const privatePayoff = hide || discreet;
  const g = useMemo(() => growth(paid?.pct ?? null, full || privatePayoff), [paid?.pct, full, privatePayoff]);
  const [unlocked, setUnlocked] = useState<Stage[]>([]);
  // Unlocking is a moment: on the first visit after crossing a stage, the new things fade in and one line says what arrived. The first ever visit just records where you are.
  useEffect(() => {
    if (g.full) return;
    try {
      const top = g.earned.reduce((m, s) => Math.max(m, s.at), 0);
      const seenRaw = localStorage.getItem(SEEN_KEY);
      const seen = seenRaw == null ? null : Number(seenRaw);
      if (seen != null && top > seen) setUnlocked(STAGES.filter((s) => s.at > seen && s.at <= top));
      if (seen == null || top > seen) localStorage.setItem(SEEN_KEY, String(top));
    } catch {
      /* the room still grows; it just cannot remember the last visit */
    }
  }, [g]);
  const growthProp = useMemo(() => ({ hidden: g.hidden, ghost: g.ghost, fadeIn: unlocked.flatMap((s) => s.nodes), polished: g.polished, bright: g.bright }), [g, unlocked]);
  const stageOf = (id: string) => STAGES.find((s) => s.nodes.includes(id));
  const weeks = weeksToNext(paid?.pct ?? null, paid?.monthsElapsed ?? null, g.next);
  const timer = useRef(0);

  useEffect(() => {
    if (!hasWebGL()) {
      setFailed("3D is switched off in Settings or this browser cannot draw it, so the picture stays.");
      return;
    }
    const request = new AbortController();
    fetch("/views/garage/3d/garage.manifest.json", { signal: request.signal, cache: retryKey ? "reload" : "default" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: Manifest) => setManifest(m))
      .catch(() => {
        if (!request.signal.aborted) setFailed("The 3D room file is not available, so the picture stays.");
      });
    return () => {
      request.abort();
      window.clearTimeout(timer.current);
    };
  }, [retryKey]);

  const objects = useMemo(() => (manifest?.nodes ?? []).filter((n) => n.kind === "object"), [manifest]);
  const views = useMemo(() => (manifest?.nodes ?? []).filter((n) => n.kind === "view"), [manifest]);
  const labels = useMemo(() => Object.fromEntries(objects.map((o) => [o.id, o.label ?? o.id])), [objects]);
  const goView = useCallback((id: string) => setTeleport((t) => ({ id, tick: (t?.tick ?? 0) + 1 })), []);

  useEffect(() => {
    if (!stagePreview.ready || intro || !motion || guideSeen.current) return;
    guideSeen.current = true;
    try {
      if (localStorage.getItem(GUIDE_KEY)) return;
      localStorage.setItem(GUIDE_KEY, "1");
    } catch { /* Keep the current visit usable when preferences cannot be saved. */ }
    setGuiding(true);
  }, [intro, motion, stagePreview.ready]);

  useEffect(() => {
    if (!guiding) return;
    if (!motion || level !== "room" || selected) { setGuiding(false); return; }
    const stops = [[2500, "view_bench"], [5000, "view_charger"], [7500, "view_shelf"]] as const;
    const jumps = stops.map(([delay, id]) => window.setTimeout(() => goView(id), delay));
    const finish = window.setTimeout(() => setGuiding(false), 10_000);
    const cancel = () => setGuiding(false);
    const room = stage.current;
    room?.addEventListener("pointerdown", cancel);
    window.addEventListener("keydown", cancel);
    return () => {
      for (const jump of jumps) window.clearTimeout(jump);
      window.clearTimeout(finish);
      room?.removeEventListener("pointerdown", cancel);
      window.removeEventListener("keydown", cancel);
    };
  }, [goView, guiding, level, motion, selected]);

  // Getting in: the stage walks to the door and sits down, we fade to black, and the Cabin opens.
  const enterCar = useCallback(() => {
    setFade(true);
    timer.current = window.setTimeout(() => router.push("/?view=cabin&in=1"), motion ? 650 : 0);
  }, [router, motion]);

  // Keys the page owns: E and F go to the stage as one-shots; Esc steps back one level (object, then the room); 1 to 5 jump to a viewpoint; L the list.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.key === "Escape" && document.fullscreenElement)) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.key === "Escape") {
        // Esc steps back exactly one level (rule 11). Stop it here so the View Dial's own Esc (back to the default view) does not also fire.
        e.preventDefault();
        e.stopPropagation();
        if (level === "detail") setLevel("object");
        else if (level === "object") setLevel("room");
        else if (level === "model") setLevel("room");
        else if (selected) setSelected(null);
        else onExit();
      } else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (e.code === "KeyE" || e.code === "KeyF") setKeyTick((k) => ({ code: e.code, tick: (k?.tick ?? 0) + 1 }));
      else if (e.key.toLowerCase() === "m") setLevel((l) => (l === "model" ? "room" : "model"));
      else if ((e.key === "Enter" || e.key === "+" || e.key === "=" || e.key === "PageUp") && selected && (level === "room" || level === "object") && !(e.target instanceof Element && e.target.closest("button, a, summary"))) {
        // Closer: from an object picked in the room to the Object level, then to the Detail level.
        e.preventDefault();
        setLevel(level === "room" ? "object" : "detail");
      } else if ((e.key === "-" || e.key === "PageDown" || e.key === "Backspace") && (level === "detail" || level === "object")) {
        e.preventDefault();
        setLevel(level === "detail" ? "object" : "room");
      } else if (e.key.toLowerCase() === "h") { setLevel("room"); goView("view_door"); }
      else if (e.key.toLowerCase() === "l") {
        e.preventDefault();
        setListOpen(true);
        window.setTimeout(() => document.querySelector<HTMLButtonElement>("[data-room-list] button")?.focus(), 60);
      } else if (e.key === "Tab" && (stage.current === e.target || stage.current?.contains(document.pointerLockElement))) {
        // Cycle inside the scene. At either end, let the browser move to the next real control.
        const index = objects.findIndex((o) => o.id === selected);
        const next = index < 0 ? (e.shiftKey ? objects.at(-1) : objects[0]) : objects[index + (e.shiftKey ? -1 : 1)];
        if (next) {
          e.preventDefault();
          setSelected(next.id);
        }
      } else if (/^[1-9]$/.test(e.key)) {
        const v = views.find((x) => x.key === e.key);
        if (v) goView(v.id);
      }
    };
    // Capture phase: this handler runs before the dial's listener on window.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [selected, level, views, objects, goView, onExit]);

  // Photograph: a PNG of the room saved by the browser to the owner's own PC (nothing is uploaded). Privacy mode: the picture holds no amounts (the room shows none), the page text is not in it.
  const savePicture = (url: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = `garage-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
  };
  const node = objects.find((n) => n.id === selected) ?? null;
  const pic = (node?.picture ?? null) as GarageId | null;
  const cash = (n: number) => (hide || discreet ? "$•••" : money(n, false));
  const temp = car.outside == null ? "not reported" : `${Math.round(car.outside)} °C`.replace("-", "−");
  const t = pic ? garageText(pic, { s: snapshot, car, reachable, discreet, cash, temp, weather }) : null;

  return (
    <div data-room-keys className="mx-auto grid w-full max-w-6xl gap-3">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the scene handles movement and object selection while focused. */}
      <section ref={stage} aria-label="Explore the garage" tabIndex={0} className="relative h-[min(78vh,46rem)] min-h-[22rem] w-full overflow-hidden rounded-[28px] border bg-black">
        {manifest && !failed && !stagePreview.timedOut && (
          <SceneLoadBoundary key={retryKey} onFailure={() => setFailed("The 3D scene could not load.")}>
            <WalkCanvas
            onReady={stagePreview.markReady}
            url="/views/garage/3d/garage.gltf"
            attach={{ url: "/views/car/3d/car.gltf", slot: "slot_car" }}
            labels={labels}
            paused={!!node && level === "room"}
            motion={motion}
            selected={selected}
            hovered={hovered}
            onHover={setHovered}
            onUse={setSelected}
            onPinch={(closer, target) => {
              if (closer && level === "room" && target) setSelected(target);
              setLevel((current) => {
                if (closer) {
                  if (current === "model") return "room";
                  if (current === "room" && target) return "object";
                  if (current === "object") return "detail";
                } else {
                  if (current === "detail") return "object";
                  if (current === "object") return "room";
                  if (current === "room") return "model";
                }
                return current;
              });
            }}
            onPrompt={setPrompt}
            onLockChange={setLocked}
            onEnterCar={enterCar}
            teleport={teleport}
            introTick={introTick}
            onIntroDone={() => setIntro(false)}
            keyTick={keyTick}
            growth={growthProp}
            level={level}
            focus={selected}
            shot={shot}
            onShot={savePicture}
            weather={weather}
            onLost={() => setFailed("The 3D picture was lost, so the picture is shown instead.")}
          />
          </SceneLoadBoundary>
        )}
        {(!stagePreview.ready || failed) && <StagePreview picture={picture} message={failed ?? (stagePreview.timedOut ? "The 3D scene did not finish loading." : "Opening the 3D scene…")}
            loading={!failed && !stagePreview.timedOut} onRetry={retry} onExit={onExit} />}


        {/* Aim point and what it is aimed at */}
        {manifest && !node && !intro ? (
          <>
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70 ring-2 ring-black/40 data-[on=true]:size-3 data-[on=true]:bg-champagne" data-on={!!hovered} />
            {prompt ? <p role="status" className="pointer-events-none absolute left-1/2 top-[56%] -translate-x-1/2 rounded-full bg-black/70 px-4 py-1.5 text-center text-sm text-white backdrop-blur">{prompt}</p> : null}
            {!locked ? (
              <p className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-fit max-w-[90%] rounded-full bg-black/70 px-4 py-1.5 text-center text-xs text-white/90 backdrop-blur">
                Click to look around with the mouse · W A S D walk · Shift run · C crouch · E open · F get in the car · Esc lets the mouse go. On a phone: tap the floor to walk, drag to look, or pinch to zoom.
              </p>
            ) : null}
          </>
        ) : null}
        {guiding && motion && <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/80 px-3 py-2 text-sm text-white">
          <span>First look around the Garage</span>
          <Btn onClick={() => setGuiding(false)}>Skip walkthrough</Btn>
        </div>}

        {/* The Object and Detail levels: a name, how to move, and keyboard and touch routes between the levels */}
        {node && (level === "object" || level === "detail") ? (
          <div className="absolute inset-x-0 bottom-3 z-10 mx-auto flex w-fit max-w-[94%] flex-wrap items-center justify-center gap-2 rounded-2xl bg-black/70 px-3 py-2 text-sm text-white backdrop-blur">
            <span className="font-medium">{node.label} · {level === "object" ? "Object view" : "Detail view"}</span>
            {level === "object" ? <Btn onClick={() => setLevel("detail")}>Closer (+)</Btn> : <Btn onClick={() => setLevel("object")}>Farther (−)</Btn>}
            <Btn onClick={() => setLevel("room")}>Back to the room (Esc)</Btn>
            <span className="text-xs text-white/70">Drag or arrow keys to turn around it</span>
          </div>
        ) : null}

        {/* Black for the walk in, and for getting into the car */}
        <div aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-700 motion-reduce:transition-none [[data-motion=off]_&]:transition-none ${fade ? "opacity-100" : intro && motion ? "opacity-40" : "opacity-0"}`} />

        <DetailDrawer open={!!node && level === "room"} onOpenChange={(o) => !o && setSelected(null)} title={node?.label ?? ""} side={selected === "obj_charger" ? "left" : "right"}>
          {selected === "obj_plaque" && (
            <>
              <p className="t-subhead mt-2 text-text-2">{!privatePayoff && paid?.endDate ? `The plan pays the loan off on ${longDate(paid.endDate)}.` : privatePayoff ? "Payoff date hidden." : "There is no payoff date in the plan yet."}</p>
              <p className="t-subhead mt-2 text-text-2">{privatePayoff ? "Paid off: •••" : paid ? `${Math.round(paid.pct)}% paid off so far. The plaque is earned at 100%.` : "The paid-off figure is not available."}</p>
              <Btn asChild variant="primary" className="mt-3"><Link href="/money/planner">Open the payoff planner</Link></Btn>
            </>
          )}
          {t && (
            <>
              {t.lines.map((l) => (
                <p key={l} className="t-subhead mt-2 text-text-2">{l}</p>
              ))}
              <Btn asChild variant="primary" className="mt-3"><Link href={t.href}>{t.label}</Link></Btn>
              {selected === "obj_car" ? <Btn className="mt-3 ml-2" onClick={() => { setSelected(null); enterCar(); }}>Get in the car</Btn> : null}
            </>
          )}
          {node ? <Btn className="mt-3" onClick={() => setLevel("object")}>Look at it closely (Enter)</Btn> : null}
          {selected === "obj_medals" ? <MedalShelf /> : null}
        </DetailDrawer>
        <p className="sr-only" aria-live="polite">{node ? `${node.label} selected` : "Nothing selected"}</p>
      </section>
      {!privatePayoff && unlocked.length ? <p role="status" className="rounded-2xl border border-champagne/40 bg-surface-1 px-4 py-2 text-sm">New since your last visit: {unlocked.map((s) => s.line).join(" ")}</p> : null}
      {!g.full && g.next ? (
        <p className="text-sm text-text-2">
          {Math.round(g.pct ?? 0)}% paid off. Next, at {g.next.at}%: {g.next.label.toLowerCase()}{weeks != null ? `, about ${weeks} ${weeks === 1 ? "week" : "weeks"} at your pace so far` : ""}.{g.ghost.length ? " Its place is marked in chalk." : ""}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onExit}>Use picture view</Btn>
        {paid && !privatePayoff ? <Btn onClick={() => writeGarageFull(!full)}>{full ? "Let the garage grow with payoff" : "Show the full garage"}</Btn> : null}
        <Btn aria-pressed={level === "model"} onClick={() => setLevel(level === "model" ? "room" : "model")}>{level === "model" ? "Back into the room (M)" : "Model view (M)"}</Btn>
        <Btn onClick={() => setShot((n) => n + 1)}>Photograph</Btn>
        <Btn onClick={() => { setIntro(true); setIntroTick((n) => n + 1); }}>Walk in again</Btn>
        {views.map((v) => (
          <button key={v.id} type="button" onClick={() => goView(v.id)} className="press min-h-11 rounded-full border px-3 text-sm">
            {v.key ? `${v.key} · ` : ""}{v.label}
          </button>
        ))}
        <span className="text-xs text-text-3">Keys: W A S D walk, mouse looks, Shift run, C crouch, E open what you aim at, F get in the car, Tab next object while the room is focused, Enter looks closer at the chosen object (then + for a detail view, − or Esc back), L the list, 1 to 5 go to a spot, H the doorway, Esc back one level.</span>
      </div>
      <details className="rounded-2xl border p-3" open={listOpen} onToggle={(e) => setListOpen((e.target as HTMLDetailsElement).open)}>
        <summary className="t-subhead min-h-11 cursor-pointer">Objects in this room as a list</summary>
        <ul data-room-list className="mt-2 grid gap-1 sm:grid-cols-2">
          {objects.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => setSelected(o.id)} className="press t-subhead min-h-11 w-full rounded-lg px-3 text-left hover:bg-surface-2">{o.label}{g.hidden.includes(o.id) ? <span className="text-text-3"> · arrives at {stageOf(o.id)?.at}%</span> : null}</button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-text-3">The objects are modelled from the reference pictures with baked shadows; the pieces are still simpler than the real things.</p>
      </details>
    </div>
  );
}
