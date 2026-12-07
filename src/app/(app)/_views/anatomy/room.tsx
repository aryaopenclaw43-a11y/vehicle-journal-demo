"use client";

import { SceneLoadBoundary, StagePreview, useStagePreview } from "@/components/views/stage-preview";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import dynamic from "next/dynamic";
import Link from "next/link";

import type { AnatomyNode } from "@/components/stage3d/anatomy-canvas";
import { Btn } from "@/components/kit";
import { useFeed } from "@/components/live/feed-status";
import { cn } from "@/lib/cn";
import { DetailDrawer } from "@/components/views/detail-drawer";
import { useCar } from "@/components/views/use-car";
import { threeAllowed } from "@/lib/three-pref";
import { useMotionAllowed } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

import { type Fact, facts } from "./facts";
import { PartDetails, PartIllustration } from "./part-details";
import { type Part, SYSTEMS } from "./parts";

// The three.js code loads only when this view is opened (work order 9, rule 9).
const AnatomyCanvas = dynamic(() => import("@/components/stage3d/anatomy-canvas"), { ssr: false, loading: () => <p className="p-4 text-sm text-text-2">Opening the model...</p> });

type ManifestNode = AnatomyNode & { label: string; note?: string };
const MODEL = "/views/anatomy/3d/anatomy.gltf";

/** Pictures of the real-looking pieces behind each wire part (illustrations, cut out from white; files in public/views/anatomy/wires/). */
const WIRE_PICS: Record<string, { slug: string; label: string }[]> = {
  "hv-junction": [{ slug: "hv-junction-box", label: "Junction box" }, { slug: "hv-compressor-cable", label: "Compressor cable" }, { slug: "hv-heater-cable", label: "Heater cable" }, { slug: "hv-contactor", label: "Contactor" }, { slug: "conn-hv-round", label: "Round high-voltage connector" }],
  "hv-battery-charge": [{ slug: "hv-battery-to-inverter", label: "Battery to rear motor" }, { slug: "hv-charge-port-to-charger", label: "Charge port to charger" }, { slug: "conn-charge-port-pigtail", label: "Charge port socket and cable" }],
  "lv-fuse-box": [{ slug: "lv-fuse-box", label: "Fuse and relay box" }],
  "lv-battery-leads": [{ slug: "lv-12v-battery-cables", label: "12-volt battery leads" }, { slug: "lv-ground-strap", label: "Ground strap" }],
  "lv-harness": [{ slug: "lv-main-harness-front", label: "Front harness" }, { slug: "lv-main-harness-rear", label: "Rear harness" }, { slug: "conn-lv-multipin", label: "Multi-pin connector" }, { slug: "conn-cable-clips-set", label: "Wiring clips" }, { slug: "conn-grommets-set", label: "Rubber grommets" }],
  "lv-door-harness-l": [{ slug: "lv-door-harness", label: "Door harness" }],
  "lv-door-harness-r": [{ slug: "lv-door-harness", label: "Door harness" }],
  "lv-interior-harness": [{ slug: "lv-dash-harness", label: "Dashboard harness" }, { slug: "lv-seat-harness", label: "Seat harness" }],
  "data-can-bus": [{ slug: "data-can-bus-twisted-pair", label: "Twisted pair" }],
  "data-cables": [{ slug: "data-ethernet-cable", label: "Screen network cable" }, { slug: "data-camera-cable", label: "Camera cable" }, { slug: "data-antenna-cable", label: "Antenna cable" }, { slug: "data-radar-cable", label: "Radar cable" }, { slug: "data-ultrasonic-sensor", label: "Parking sensor" }],
};

const hasWebGL = threeAllowed;

/**
 * Anatomy in 3D (work order 9, C2, first version). The same parts as the picture Anatomy, as separate pieces of one museum model. A slider scrubs
 * the explode; with motion off the two buttons are the only stops. The parts list is the accessible route to every piece.
 */
export function AnatomyRoom({ snapshot, onExit }: { snapshot: CarSnapshot; onExit: () => void }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const motion = useMotionAllowed();
  const [nodes, setNodes] = useState<ManifestNode[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const stagePreview = useStagePreview();
  const retryKey = stagePreview.attempt;
  const retry = () => {
    setProblem(null);
    stagePreview.retry();
  };
  const picture = "/views/anatomy/n1-720.webp";
  const [factor, setFactor] = useState(0);
  const [system, setSystem] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [hov, setHov] = useState<string | null>(null);
  const [home, setHome] = useState(0);
  const raf = useRef(0);

  useEffect(() => {
    if (!hasWebGL()) {
      setProblem("3D is switched off in Settings or this browser cannot draw it. The picture view is still here.");
      return;
    }
    const request = new AbortController();
    fetch("/views/anatomy/3d/anatomy.manifest.json", { signal: request.signal, cache: retryKey ? "reload" : "default" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: { nodes: ManifestNode[] }) => setNodes(m.nodes.map((n) => ({ ...n, id: n.id.replace(/^part_/, "") }))))
      .catch(() => {
        if (!request.signal.aborted) setProblem("The 3D parts could not be loaded. The picture view is still here.");
      });
    return () => request.abort();
  }, [retryKey]);

  // One animation scrubs the explode; with motion off it is a cut between the two ends.
  const goTo = useCallback((to: number) => {
    cancelAnimationFrame(raf.current);
    if (!motion) return setFactor(to);
    const from = factor;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setFactor(from + (to - from) * e);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [factor, motion]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.fullscreenElement || e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      if (sel) setSel(null);
      else if (system) setSystem(null);
      else onExit();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [sel, system, onExit]);

  const byId = useMemo(() => new Map((nodes ?? []).map((n) => [`part_${n.id}`, n])), [nodes]);
  const chosen = sel ? byId.get(sel) : undefined;
  const part: Part | null = chosen ? { id: chosen.id as Part["id"], label: chosen.label, system: chosen.system as Part["system"], d: "" } : null;
  const f: Fact | null = part ? facts(part, car, snapshot) : null;

  return (
    <div data-room-keys className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onExit}>Use picture view</Btn>
        <Btn onClick={() => goTo(factor > 0.5 ? 0 : 1)}>{factor > 0.5 ? "Assemble" : "Take apart"}</Btn>
        <label className="flex min-h-11 items-center gap-2 text-sm text-text-2">
          Explode
          <input type="range" min={0} max={1} step={0.01} value={factor} onChange={(e) => { cancelAnimationFrame(raf.current); setFactor(Number(e.target.value)); }} aria-label="How far the parts are pulled apart" className="h-11 w-40 sm:w-64" />
        </label>
        <Btn onClick={() => setHome((h) => h + 1)}>Reset view</Btn>
      </div>

      <div className="grid gap-3 lg:grid-cols-[11rem_minmax(0,1fr)] lg:items-start">
        <fieldset aria-label="Show a system" className="min-w-0 flex flex-wrap gap-1.5 lg:flex-col">
          <button type="button" aria-pressed={system == null} onClick={() => { setSystem(null); setSel(null); }} className={cn("press min-h-11 rounded-lg border px-3 text-left text-sm", system == null && "border-champagne text-champagne")}>All parts</button>
          {SYSTEMS.map((x) => (
            <button key={x.id} type="button" aria-pressed={system === x.id} onClick={() => { setSystem(x.id); setSel(null); if (factor < 0.5) goTo(1); }} className={cn("press min-h-11 rounded-lg border px-3 text-left text-sm", system === x.id && "border-champagne text-champagne")}>{x.label}</button>
          ))}
        </fieldset>
        <div className="relative h-[min(86dvh,64rem)] min-h-96 w-full overflow-hidden rounded-[28px] border bg-black [&:fullscreen]:h-screen [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
          {nodes && !problem && !stagePreview.timedOut && (
          <SceneLoadBoundary key={retryKey} onFailure={() => setProblem("The 3D scene could not load.")}>
            <AnatomyCanvas onReady={stagePreview.markReady} url={MODEL} nodes={nodes} factor={factor} system={system} selected={sel} hovered={hov} onSelect={setSel} onHover={setHov} motion={motion} home={home} onLost={() => setProblem("The 3D view stopped. The picture view is still here.")} />
          </SceneLoadBoundary>
        )}
        {(!stagePreview.ready || problem) && <StagePreview picture={picture} message={problem ?? (stagePreview.timedOut ? "The 3D scene did not finish loading." : "Opening the 3D scene…")}
            loading={!problem && !stagePreview.timedOut} onRetry={retry} onExit={onExit} />}

          <DetailDrawer open={!!part} onOpenChange={(o) => !o && setSel(null)} title={part?.label ?? ""}>
            {part && f && (
              <>
                <p className="t-footnote text-text-3">{SYSTEMS.find((x) => x.id === part.system)?.label} · a simplified model, not the exact shape</p>
                <PartIllustration id={part.id} label={part.label} />
                <PartDetails id={part.id} />
                {chosen?.note ? <p className="t-subhead mt-2 text-text-2">{chosen.note} <span className="text-text-3">Drawn as an illustration of the kind of route, not from a factory wiring diagram.</span></p> : null}
                {chosen && WIRE_PICS[chosen.id] ? (
                  <ul className="mt-3 grid grid-cols-2 gap-2" aria-label="Pictures of the pieces">
                    {WIRE_PICS[chosen.id].map((w) => (
                      <li key={w.slug} className="rounded-xl border bg-surface-2 p-2 text-center">
                        {/* biome-ignore lint/performance/noImgElement: small local cut-out */}
                        <img src={`/views/anatomy/wires/wire-${w.slug}.webp`} alt={`${w.label}, an illustration`} loading="lazy" decoding="async" className="mx-auto h-20 w-full object-contain" />
                        <span className="t-footnote text-text-2">{w.label}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {f.lines.map((l) => <p key={l} className="t-subhead mt-2 text-text-2">{l}</p>)}
                {f.href && <Btn asChild variant="primary" className="mt-3"><Link href={f.href}>{f.hrefLabel}</Link></Btn>}
              </>
            )}
          </DetailDrawer>
        </div>
      </div>

      <details className="rounded-2xl border bg-surface-1 p-4">
        <summary className="t-headline min-h-11 cursor-pointer">Where the wires run (an illustration, seen from above)</summary>
        {/* biome-ignore lint/performance/noImgElement: one local picture, opened on demand */}
        <img src="/views/anatomy/wires/wire-map-1344.webp" srcSet="/views/anatomy/wires/wire-map-720.webp 720w, /views/anatomy/wires/wire-map-1344.webp 1344w" sizes="(max-width: 768px) 100vw, 900px" alt="The car seen from above with high-voltage cables in orange, low-voltage in blue and data in grey. It shows the idea of the wiring, not a factory diagram." loading="lazy" decoding="async" className="mx-auto mt-3 w-full max-w-4xl rounded-xl bg-white" />
        <p className="t-footnote mt-2 text-text-3">Orange is high voltage (the thick battery cables), blue is the 12-volt wiring, grey is data. A generated illustration of the kind of layout, not the real routes.</p>
      </details>

      <section aria-label="All parts as a list" className="rounded-2xl border bg-surface-1 p-4">
        <h2 className="t-headline">All {nodes?.length ?? 0} parts</h2>
        {SYSTEMS.map((sy) => (
          <div key={sy.id} className="mt-2">
            <p className="t-footnote font-semibold text-text-2">{sy.label}</p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {(nodes ?? []).filter((n) => n.system === sy.id).map((n) => (
                <li key={n.id}>
                  <button type="button" aria-pressed={sel === `part_${n.id}`} onClick={() => { if (factor < 0.5) goTo(1); setSel(`part_${n.id}`); }} onMouseEnter={() => setHov(`part_${n.id}`)} onMouseLeave={() => setHov(null)} onFocus={() => setHov(`part_${n.id}`)} onBlur={() => setHov(null)} className="press min-h-11 w-full rounded-lg px-3 text-left t-subhead hover:bg-surface-2 aria-pressed:text-champagne">{n.label}</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
