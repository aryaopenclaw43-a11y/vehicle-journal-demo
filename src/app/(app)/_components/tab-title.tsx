"use client";

import { useEffect } from "react";

import { usePathname } from "next/navigation";

import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";

/**
 * H2 (19): the browser tab reads "68% · Model 3" and its icon is a tiny battery ring at the live level, drawn on a canvas.
 * Without a live battery reading, or if drawing fails, the tab keeps its normal title and icon.
 */
export function TabTitle({ carName }: { carName: string }) {
  const { snap } = useLive();
  const path = usePathname();
  const pct = num(snap?.values.battery_level?.value);
  const charging = snap?.values.state?.value === "charging";
  // biome-ignore lint/correctness/useExhaustiveDependencies: Next resets the tab title on navigation.
  useEffect(() => {
    if (pct == null) return;
    const short = carName.split(" ").slice(0, 2).join(" ");
    const apply = () => {
      document.title = `${Math.round(pct)}% · ${short}`;
    };
    apply();
    // Next sets the page title when the route changes; set ours again just after.
    const t = window.setTimeout(apply, 250);
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      if (g) {
        g.lineWidth = 9;
        g.lineCap = "round";
        g.strokeStyle = "rgba(160,160,160,0.35)";
        g.beginPath();
        g.arc(32, 32, 24, 0.75 * Math.PI, 2.25 * Math.PI);
        g.stroke();
        g.strokeStyle = charging ? "#78d796" : pct <= 10 ? "#e39a93" : pct <= 20 ? "#e3b27a" : "#d8c29d";
        g.beginPath();
        g.arc(32, 32, 24, 0.75 * Math.PI, (0.75 + 1.5 * (pct / 100)) * Math.PI);
        g.stroke();
        let link = document.querySelector<HTMLLinkElement>('link[data-live-icon]');
        if (!link) {
          link = document.createElement("link");
          link.rel = "icon";
          link.type = "image/png";
          link.setAttribute("data-live-icon", "");
          document.head.appendChild(link);
        }
        link.href = c.toDataURL("image/png");
      }
    } catch {
      /* keep the normal icon */
    }
    return () => window.clearTimeout(t);
  }, [pct, charging, path, carName]);
  return null;
}
