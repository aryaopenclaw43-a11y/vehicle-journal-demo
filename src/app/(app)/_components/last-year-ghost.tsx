"use client";

import { useEffect, useState } from "react";
import { useDiscreet } from "@/lib/motion-pref";
import { validDay } from "@/lib/timeline";

export function LastYearGhostNote() {
  const discreet = useDiscreet();
  const [start, setStart] = useState<string | null>(null);
  useEffect(() => {
    if (discreet) return;
    const controller = new AbortController();
    void fetch("/api/position-history-start", { signal: controller.signal }).then((r) => r.json()).then((body: { start?: string }) => {
      if (typeof body.start === "string" && validDay(body.start)) setStart(body.start);
    }).catch(() => { /* Leave the link hidden when its start date is unavailable. */ });
    return () => controller.abort();
  }, [discreet]);
  if (discreet || !start) return null;
  const date = new Date(`${start}T12:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  const label = date.toLocaleDateString("en-CA", { timeZone: "UTC", dateStyle: "long" });
  return <p className="text-xs text-text-2">Last year’s ghost is unavailable. Position coverage began on {start}. The first yearly comparison requires coverage through {label}.</p>;
}
