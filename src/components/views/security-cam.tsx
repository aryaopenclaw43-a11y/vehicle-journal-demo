"use client";

import { useEffect, useState } from "react";

import { useLive } from "@/components/live/live-provider";
import { useDiscreet, useMotionAllowed } from "@/lib/motion-pref";
import { useTouches } from "@/lib/touches";

const CLOCK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "UTC",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export function useSecurityCam() {
  const { snap, mode } = useLive();
  const { on } = useTouches();
  const discreet = useDiscreet();
  const confirmed = (mode === "live" || mode === "polling") && snap?.connected;
  return Boolean(confirmed && snap?.values.state?.value === "asleep" && on.has("security-cam") && !discreet);
}

export function SecurityCamOverlay() {
  const motion = useMotionAllowed();
  const [time, setTime] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setTime(new Date());
    update();
    if (!motion) return;
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [motion]);

  return (
    <div className="security-cam-overlay" data-security-cam>
      <div className="security-cam-label">
        <span aria-hidden="true">CAM 1 · HOME</span>
        <span>Illustration</span>
      </div>
      {time && <time className="security-cam-label" dateTime={time.toISOString()} aria-hidden="true">{CLOCK.format(time)} CT</time>}
    </div>
  );
}
