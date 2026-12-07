"use client";

import { SceneLoadBoundary, StagePreview, useStagePreview } from "@/components/views/stage-preview";

import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";

import type { CabinScreen } from "@/components/stage3d/cabin-canvas";
import { Btn, Disclosure } from "@/components/kit";
import { threeAllowed } from "@/lib/three-pref";
import { useMotionAllowed } from "@/lib/motion-pref";

import type { SpotId } from "./hotspots";

// The three.js code loads only when this room is opened (work order 9, rule 9).
const CabinCanvas = dynamic(() => import("@/components/stage3d/cabin-canvas"), { ssr: false, loading: () => <p className="p-4 text-sm text-text-2">Opening the cabin...</p> });

type Node = { id: string; kind: "object" | "view"; label?: string; picture?: SpotId; key?: string };

const hasWebGL = threeAllowed;

/**
 * Sit inside (work order 9, D1, first version): the black interior in 3D from a fixed seat. Drag or use the arrow keys to look, scroll to zoom, lean toward the
 * centre screen, change seat. Every object opens the same drawer as the picture Cabin (the page passes it in), with the same real values.
 */
export function CabinRoom({ ambient, daylight, weather, parked, screen, cluster, selected, onPick, drawer, onExit }: {
  ambient: { color: string; pulse: boolean; note: string };
  daylight: number;
  weather?: "clear" | "cloud" | "rain" | "snow";
  parked?: boolean;
  screen: CabinScreen;
  cluster: string;
  selected: SpotId | null;
  onPick: (id: SpotId | null) => void;
  drawer: ReactNode;
  onExit: () => void;
}) {
  const router = useRouter();
  const motion = useMotionAllowed();
  const [nodes, setNodes] = useState<Node[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const stagePreview = useStagePreview();
  const retryKey = stagePreview.attempt;
  const retry = () => {
    setFailed(null);
    stagePreview.retry();
  };
  const picture = daylight >= 0.5 ? "/views/cabin/k2-day-720.webp" : "/views/cabin/k1-night-720.webp";
  const [hovered, setHovered] = useState<string | null>(null);
  const [seat, setSeat] = useState({ id: "view_driver", tick: 0 });
  const [lean, setLean] = useState(false);
  const [fade, setFade] = useState(true);

  useEffect(() => {
    if (!hasWebGL()) {
      setFailed("3D is switched off in Settings or this browser cannot draw it, so the picture stays.");
      return;
    }
    const request = new AbortController();
    fetch("/views/cabin/3d/cabin.manifest.json", { signal: request.signal, cache: retryKey ? "reload" : "default" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: { nodes: Node[] }) => setNodes(m.nodes))
      .catch(() => {
        if (!request.signal.aborted) setFailed("The 3D cabin file is not available, so the picture stays.");
      });
    const t = window.setTimeout(() => setFade(false), 60);
    return () => {
      request.abort();
      window.clearTimeout(t);
    };
  }, [retryKey]);

  const objects = useMemo(() => (nodes ?? []).filter((n) => n.kind === "object"), [nodes]);
  const seats = useMemo(() => (nodes ?? []).filter((n) => n.kind === "view"), [nodes]);
  const byId = useMemo(() => new Map(objects.map((o) => [o.id, o])), [objects]);
  const go = useCallback((id: string) => {
    setLean(id === "view_screen");
    setSeat((s) => ({ id: id === "view_screen" ? s.id : id, tick: s.tick + 1 }));
  }, []);
  const select = useCallback((id: string) => { const p = byId.get(id)?.picture; if (p) onPick(p); }, [byId, onPick]);
  const selectedNode = objects.find((o) => o.picture === selected)?.id ?? null;

  // Getting out walks you back into the garage.
  const getOut = useCallback(() => {
    setFade(true);
    window.setTimeout(() => router.push("/?view=garage&in=1"), motion ? 500 : 0);
  }, [motion, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.key === "Escape" && document.fullscreenElement)) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (selected) onPick(null);
        else onExit();
      } else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (e.key.toLowerCase() === "f") getOut();
      else if (e.key.toLowerCase() === "l") setLean((v) => !v);
      else if (e.key.toLowerCase() === "h") { setLean(false); go("view_driver"); }
      else if (/^[1-3]$/.test(e.key)) {
        const v = seats.find((x) => x.key === e.key);
        if (v) go(v.id);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, seats, go, getOut, onPick, onExit]);

  return (
    <div data-room-keys className="mx-auto grid w-full max-w-6xl gap-3">
      <div className="relative h-[min(78vh,46rem)] min-h-[22rem] w-full overflow-hidden rounded-[28px] border bg-black">
        {nodes && !failed && !stagePreview.timedOut && (
          <SceneLoadBoundary key={retryKey} onFailure={() => setFailed("The 3D scene could not load.")}>
            <CabinCanvas
            onReady={stagePreview.markReady}
            url="/views/cabin/3d/cabin.gltf"
            hovered={hovered}
            selected={selectedNode}
            onHover={setHovered}
            onSelect={select}
            seat={seat}
            lean={lean}
            motion={motion}
            daylight={daylight}
            weather={weather}
            parked={parked}
            ambient={ambient}
            screen={screen}
            cluster={cluster}
            paused={selected != null}
            onLost={() => setFailed("The 3D picture was lost, so the picture is shown instead.")}
          />
          </SceneLoadBoundary>
        )}
        {(!stagePreview.ready || failed) && <StagePreview picture={picture} message={failed ?? (stagePreview.timedOut ? "The 3D scene did not finish loading." : "Opening the 3D scene…")}
            loading={!failed && !stagePreview.timedOut} onRetry={retry} onExit={onExit} />}

        {hovered && !selected ? <p role="status" className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-black/70 px-4 py-1.5 text-sm text-white backdrop-blur">{byId.get(hovered)?.label}</p> : null}
        <p className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[92%] rounded-full bg-black/60 px-4 py-1 text-center text-xs text-white/85 backdrop-blur">Drag to look around · scroll to zoom · tap anything to open it · {ambient.note}</p>
        <div aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-700 motion-reduce:transition-none [[data-motion=off]_&]:transition-none ${fade ? "opacity-100" : "opacity-0"}`} />
        {drawer}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={onExit}>Use picture view</Btn>
        <Btn onClick={getOut}>Get out (garage)</Btn>
        {seats.filter((v) => v.id !== "view_screen").map((v) => (
          <button key={v.id} type="button" aria-pressed={!lean && seat.id === v.id} onClick={() => go(v.id)} className="press min-h-11 rounded-full border px-3 text-sm aria-pressed:border-champagne aria-pressed:text-champagne">{v.key} · {v.label}</button>
        ))}
        <button type="button" aria-pressed={lean} onClick={() => setLean((v) => !v)} className="press min-h-11 rounded-full border px-3 text-sm aria-pressed:border-champagne aria-pressed:text-champagne">L · Lean toward the screen</button>
        <span className="text-xs text-text-3">Keys: arrows look, + and − zoom, 1 to 3 seats, L lean, F get out, H the driver&apos;s seat, Esc back.</span>
      </div>
      <Disclosure label="Cabin details as a list">
        <ul className="grid gap-1 sm:grid-cols-2">
          {objects.map((o) => (
            <li key={o.id}><button type="button" onClick={() => select(o.id)} className="press t-subhead min-h-11 w-full rounded-lg px-3 text-left hover:bg-surface-2">{o.label}</button></li>
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}
