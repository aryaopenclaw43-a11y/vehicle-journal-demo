"use client";

import { useEffect, useState } from "react";

import { skyFor } from "@/lib/scenes";
import { sunTimes } from "@/lib/sun";

type Phase = "dawn" | "day" | "dusk" | "night";

function phaseNow(): Phase {
  const now = new Date();
  const s = sunTimes(now);
  if (!s) return "day";
  const m = 60_000;
  const t = now.getTime();
  const rise = s.sunrise.getTime();
  const set = s.sunset.getTime();
  if (t >= rise - 45 * m && t < rise + 30 * m) return "dawn";
  if (t >= set - 30 * m && t < set + 45 * m) return "dusk";
  return t >= rise && t < set ? "day" : "night";
}

const TINT: Record<Phase, string> = {
  dawn: "linear-gradient(180deg, rgb(227 154 147 / 0.11), rgb(227 178 122 / 0.05) 45%, transparent 75%)",
  day: "linear-gradient(180deg, rgb(157 184 217 / 0.08), transparent 60%)",
  dusk: "linear-gradient(180deg, rgb(196 171 214 / 0.11), rgb(227 154 147 / 0.05) 50%, transparent 78%)",
  night: "linear-gradient(180deg, rgb(70 90 140 / 0.13), rgb(40 50 90 / 0.05) 55%, transparent 85%)",
};

// Fixed pseudo-random numbers, so the server and the browser draw the same sky.
const r = (i: number, k: number) => ((i * 9301 + k * 49297) % 233280) / 233280;

/**
 * L3: today's sky behind the journal. Clear, cloud, rain or snow from the forecast, and dawn, day, dusk or night from the
 * time in Demo region. Very low contrast and behind everything, so text keeps its contrast. Snow is at most 40 slow flakes.
 * It stands still with "Background motion" off or reduced motion, and pauses in a hidden tab (see globals.css).
 */
export function SkyLayer({ code, photoScene }: { code: number | null; photoScene: boolean }) {
  const sky = skyFor(code);
  const [phase, setPhase] = useState<Phase>("day");
  useEffect(() => {
    setPhase(phaseNow());
    const id = window.setInterval(() => setPhase(phaseNow()), 5 * 60_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="sky" aria-hidden="true" data-sky={sky} data-phase={phase} data-photo={photoScene}>
      <div className="absolute inset-0" style={{ background: TINT[phase] }} />
      {sky === "clear" && (
        <div
          className="sky-glow absolute -top-24 right-[8%] size-[360px] rounded-full"
          style={{ background: phase === "night" ? "radial-gradient(circle, rgb(200 210 240 / 0.09), transparent 65%)" : "radial-gradient(circle, rgb(227 190 130 / 0.10), transparent 65%)" }}
        />
      )}
      {sky === "cloud" &&
        [0, 1, 2].map((i) => (
          <div key={i} className="sky-cloud" style={{ top: `${-6 + i * 11}%`, left: `${10 + i * 28}%`, width: 380 + i * 90, height: 150 + i * 30, background: "rgb(180 190 205 / 0.07)", animationDuration: `${55 + i * 20}s` }} />
        ))}
      {sky === "snow" &&
        Array.from({ length: 36 }, (_, i) => (
          <span key={i} className="sky-flake" style={{ left: `${r(i, 1) * 100}%`, ["--dur" as string]: `${18 + r(i, 2) * 12}s`, ["--delay" as string]: `${-r(i, 3) * 30}s`, ["--sway" as string]: `${(r(i, 4) - 0.5) * 80}px`, width: 3 + r(i, 5) * 3, height: 3 + r(i, 5) * 3 }} />
        ))}
      {sky === "rain" &&
        Array.from({ length: 28 }, (_, i) => (
          <span key={i} className="sky-drop" style={{ left: `${r(i, 1) * 100}%`, ["--dur" as string]: `${1.8 + r(i, 2) * 1.4}s`, ["--delay" as string]: `${-r(i, 3) * 3}s` }} />
        ))}
    </div>
  );
}
