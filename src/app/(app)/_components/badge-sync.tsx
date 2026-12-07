"use client";

import { useEffect } from "react";

import { useLiveValue } from "@/components/live/live-provider";
import { useBadgeMode } from "@/lib/badge-mode";
import { num } from "@/lib/car";
import { useDiscreet } from "@/lib/motion-pref";

/**
 * Icon badge (work order 8, item 124): when the dashboard is installed as an app and the browser supports it, the app icon shows the battery percent.
 * It only runs while the dashboard is open (or kept alive by the browser); a closed phone app cannot update it without an outside push service, which this dashboard
 * does not use. Browsers that cannot badge do nothing.
 */
export function BadgeSync({ alerts }: { alerts: number }) {
  const battery = num(useLiveValue("battery_level"));
  const mode = useBadgeMode();
  const discreet = useDiscreet();
  const count = mode === "attention" ? alerts : mode === "battery" && battery !== null && battery >= 0 && battery <= 100 ? Math.round(battery) : 0;
  useEffect(() => {
    if (!navigator.setAppBadge) return;
    const update = discreet || count <= 0 ? (navigator.clearAppBadge?.() ?? navigator.setAppBadge(0)) : navigator.setAppBadge(count);
    void update.catch(() => { /* The operating system can decline badge updates. */ });
  }, [count, discreet]);
  return null;
}
