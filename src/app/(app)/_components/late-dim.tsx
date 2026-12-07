"use client";

import { useEffect } from "react";

import { useLateDimOff } from "@/lib/motion-pref";

/** H1 (9): in the night theme after 10 p.m. in Demo region (until 5 a.m.), brightness drops a further 10% and whites warm a little. */
export function LateDim() {
  const off = useLateDimOff();
  useEffect(() => {
    const apply = () => {
      const hour = Number(new Intl.DateTimeFormat("en-CA", { hour: "numeric", hour12: false, timeZone: "UTC" }).format(new Date()));
      const late = !off && (hour >= 22 || hour < 5);
      if (late) document.documentElement.dataset.late = "1";
      else delete document.documentElement.dataset.late;
    };
    apply();
    const id = window.setInterval(apply, 5 * 60_000);
    return () => window.clearInterval(id);
  }, [off]);
  return null;
}
