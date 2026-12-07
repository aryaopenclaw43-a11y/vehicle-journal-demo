"use client";

import { type RefObject, useEffect, useState } from "react";

import { Smartphone } from "lucide-react";

import { motionAllowed, useTilt, useTiltAsked, writeTilt } from "@/lib/motion-pref";

type Ask = { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * G4 (16): on a phone, tilting the device shifts the stage layers a few pixels (the car one way, the wall the other) for
 * depth. iOS needs a tap to allow motion, so a small "Enable tilt" chip asks once; the answer is remembered and the chip
 * never comes back. Nothing happens under reduced motion or with Background motion off.
 */
export function TiltLook({ target }: { target: RefObject<HTMLElement | null> }) {
  const on = useTilt();
  const asked = useTiltAsked();
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    setPhone(window.matchMedia("(pointer: coarse)").matches && "DeviceOrientationEvent" in window);
  }, []);

  useEffect(() => {
    const el = target.current;
    if (!on || !phone || !el) return;
    const move = (e: DeviceOrientationEvent) => {
      if (!motionAllowed()) return;
      const x = Math.max(-1, Math.min(1, (e.gamma ?? 0) / 25));
      const y = Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 25));
      el.style.setProperty("--tx", x.toFixed(3));
      el.style.setProperty("--ty", y.toFixed(3));
    };
    window.addEventListener("deviceorientation", move);
    return () => {
      window.removeEventListener("deviceorientation", move);
      el.style.setProperty("--tx", "0");
      el.style.setProperty("--ty", "0");
    };
  }, [on, phone, target]);

  if (!phone || asked || !motionAllowed()) return null;
  return (
    <button
      type="button"
      onClick={async () => {
        const D = DeviceOrientationEvent as unknown as Ask;
        try {
          writeTilt(D.requestPermission ? (await D.requestPermission()) === "granted" : true);
        } catch {
          writeTilt(false);
        }
      }}
      className="press t-caption material absolute bottom-3 left-3 z-[2] inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold lg:hidden"
    >
      <Smartphone className="size-4" aria-hidden />
      Enable tilt
    </button>
  );
}
