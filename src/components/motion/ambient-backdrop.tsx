"use client";

import { useEffect, useRef, useState } from "react";

import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";
import { readMotionOff, useMotionOff } from "@/lib/motion-pref";

// Fine grain stops gradient banding and gives the dark floor a material feel.
const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>",
)}")`;

/**
 * A fixed layer behind everything: light drifting slowly over a dark studio floor, a soft glow that follows the mouse,
 * fine grain, and a vignette. It reacts to the car: charging turns the champagne light sage, cold below 0 °C
 * brightens the mist light, driving drifts 1.5x faster, asleep or offline dims everything by half.
 * It pauses in a hidden tab, is static under reduced motion or when "Background motion" is off, and drops its pointer
 * layer first, then the drift, if the frame rate cannot be held.
 */
export function AmbientBackdrop() {
  const { snap } = useLive();
  const off = useMotionOff();
  const [pointer, setPointer] = useState(false);
  const [drift, setDrift] = useState(true);
  const glow = useRef<HTMLDivElement>(null);

  const v = (k: string) => snap?.values[k]?.value;
  const state = v("state");
  const charging = state === "charging";
  const driving = state === "driving";
  const dim = !snap || !snap.connected || state === "asleep" || state === "offline" || state === "suspended";
  const temp = num(v("outside_temp"));
  const cold = temp != null && temp < 0;

  // Keep the page attributes in step with the preference and the tab's visibility.
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.motion = readMotionOff() ? "off" : "on";
    const vis = () => {
      html.dataset.ambHidden = String(document.visibilityState === "hidden");
    };
    vis();
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.motion = off ? "off" : "on";
  }, [off]);

  // Pointer light: only on a mouse, followed with a soft lag from one passive listener.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(pointer: fine)").matches;
    setPointer(fine && !reduce && !off);
  }, [off]);
  useEffect(() => {
    if (!pointer || !drift) return;
    const el = glow.current;
    if (!el) return;
    let tx = window.innerWidth / 2;
    let ty = window.innerHeight / 3;
    let x = tx;
    let y = ty;
    let id = 0;
    const move = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!id) id = requestAnimationFrame(tick);
    };
    const tick = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      el.style.transform = `translate3d(${x - 320}px, ${y - 320}px, 0)`;
      id = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 && document.visibilityState === "visible" ? requestAnimationFrame(tick) : 0;
    };
    window.addEventListener("pointermove", move, { passive: true });
    tick();
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(id);
    };
  }, [pointer, drift]);

  // Frame-time check: if the owner's PC cannot hold 60 fps, drop the pointer layer first, then the drift.
  useEffect(() => {
    if (off || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stage = 0;
    let frames = 0;
    let last = performance.now();
    let sum = 0;
    let id = 0;
    const probe = (now: number) => {
      if (document.visibilityState === "visible") {
        sum += now - last;
        frames++;
      }
      last = now;
      if (frames >= 120) {
        if (sum / frames > 22) {
          if (stage === 0) setPointer(false);
          else setDrift(false);
          stage++;
        } else stage = 9;
        sum = 0;
        frames = 0;
      }
      if (stage < 2) id = requestAnimationFrame(probe);
    };
    const t = window.setTimeout(() => {
      last = performance.now();
      id = requestAnimationFrame(probe);
    }, 2500);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(id);
    };
  }, [off]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ opacity: dim ? 0.5 : 1, transition: "opacity 1200ms var(--ease-in-out)", ["--amb-speed" as string]: driving ? 1.5 : undefined }}
    >
      <div className="amb-blob amb-a" style={{ opacity: charging ? 0 : 1, animationPlayState: drift ? undefined : "paused" }} />
      <div className="amb-blob amb-a2" style={{ opacity: charging ? 1 : 0, animationPlayState: drift ? undefined : "paused" }} />
      <div className="amb-blob amb-b" style={{ background: cold ? "var(--amb-cold)" : undefined, transition: "background-color 1200ms var(--ease-in-out)", animationPlayState: drift ? undefined : "paused" }} />
      <div className="amb-blob amb-c" style={{ animationPlayState: drift ? undefined : "paused" }} />
      {pointer && drift && (
        <div
          ref={glow}
          className="amb-pointer absolute top-0 left-0 size-[640px] rounded-full will-change-transform"
          style={{ background: "radial-gradient(closest-side, var(--amb-pointer), transparent)" }}
        />
      )}
      <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: GRAIN }} />
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at center, transparent 55%, var(--amb-vignette))" }} />
    </div>
  );
}
