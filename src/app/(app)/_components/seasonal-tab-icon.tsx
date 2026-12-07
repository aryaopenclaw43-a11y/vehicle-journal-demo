"use client";

import { useEffect } from "react";

import { useTouches } from "@/lib/touches";

const month = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", month: "numeric" });

export function SeasonalTabIcon() {
  const { on } = useTouches();
  const enabled = on.has("seasonal-tab-icon");

  useEffect(() => {
    if (!enabled) return;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.type = "image/svg+xml";
    icon.sizes.add("any");
    icon.dataset.seasonalIcon = "";
    const refresh = () => {
      const current = Number(month.format(new Date()));
      const season = ["winter", "spring", "summer", "autumn"][Math.floor((current % 12) / 3)];
      const path = `/pwa-icon/season-${season}`;
      if (icon.getAttribute("href") !== path) icon.href = path;
    };
    refresh();
    document.head.append(icon);
    const timer = window.setInterval(refresh, 60_000);
    return () => { window.clearInterval(timer); icon.remove(); };
  }, [enabled]);

  return null;
}
