"use client";

import { useEffect } from "react";

import { readOfflineTelemetry, useDiscreet, useOfflineTelemetry } from "@/lib/motion-pref";

const FIVE_MIN = 5 * 60_000;

/**
 * Installs the offline page. This browser can opt in to saving its most recent Glance reading.
 */
export function OfflineWorker() {
  const enabled = useOfflineTelemetry();
  const discreet = useDiscreet();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => { /* The Journal remains usable without offline support. */ });
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (!enabled || discreet) {
      void navigator.serviceWorker.ready.then((r) => {
        if (!readOfflineTelemetry()) r.active?.postMessage("clear");
      }).catch(() => { /* The Journal remains usable without offline support. */ });
      return;
    }
    const controller = new AbortController();
    const refresh = () => {
      if (navigator.serviceWorker.controller && readOfflineTelemetry() && document.visibilityState === "visible") {
        void fetch("/api/glance", {
          cache: "no-store",
          headers: { "X-Journal-Offline": "save" },
          signal: controller.signal,
        }).catch(() => { /* The Journal remains usable without offline support. */ });
      }
    };
    const first = window.setTimeout(refresh, 4000);
    const t = window.setInterval(refresh, FIVE_MIN);
    return () => {
      controller.abort();
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, [enabled, discreet]);

  return null;
}
