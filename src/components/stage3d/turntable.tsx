"use client";

import { useEffect, useState } from "react";

import dynamic from "next/dynamic";

import { useMotionAllowed } from "@/lib/motion-pref";
import { threeAllowed } from "@/lib/three-pref";

// The three.js code loads only when a turntable is shown (work order 9, rule 9).
const TurntableCanvas = dynamic(() => import("./turntable-canvas"), { ssr: false, loading: () => <p className="p-4 text-sm text-text-2">Opening the turntable...</p> });

export const canDrawThreeD = threeAllowed;

/**
 * The car alone on a turntable, turning slowly. Left and right buttons (and the arrow keys) turn it by hand for people who cannot drag. If 3D cannot run here
 * it says so in one calm line and the page around it stays as it was.
 */
export function Turntable({ drift = false, controls = true, className }: { drift?: boolean; controls?: boolean; className?: string }) {
  const motion = useMotionAllowed();
  const [ok, setOk] = useState<boolean | null>(null);
  const [lost, setLost] = useState(false);
  const [nudge, setNudge] = useState<{ dir: number; tick: number } | null>(null);
  const [doors, setDoors] = useState(false);
  useEffect(() => setOk(canDrawThreeD()), []);
  if (ok === false || lost) return <p className="p-4 text-sm text-text-2" role="status">3D is switched off in Settings or this browser cannot draw it, so the picture stays.</p>;
  return (
    <div className={`relative size-full ${className ?? ""}`}>
      {ok ? <TurntableCanvas url="/views/car/3d/car.gltf" motion={motion} drift={drift} nudge={nudge} doors={doors} onLost={() => setLost(true)} /> : null}
      {controls && ok ? (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
          {[-1, 1].map((d) => (
            <button key={d} type="button" onClick={() => setNudge((n) => ({ dir: d, tick: (n?.tick ?? 0) + 1 }))} className="press min-h-11 rounded-full border bg-black/60 px-4 text-sm text-white backdrop-blur">
              {d < 0 ? "Turn left" : "Turn right"}
            </button>
          ))}
          <button type="button" aria-pressed={doors} onClick={() => setDoors((v) => !v)} className="press min-h-11 rounded-full border bg-black/60 px-4 text-sm text-white backdrop-blur">
            {doors ? "Close doors" : "Open doors"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
