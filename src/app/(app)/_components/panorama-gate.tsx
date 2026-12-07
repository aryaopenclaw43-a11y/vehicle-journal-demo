"use client";

import { useTouches } from "@/lib/touches";

import { PanoramaStrip } from "./panorama-strip";

/** Mounts the Panorama strip only when its Touch is on, so the page makes no extra request otherwise. */
export function PanoramaGate() {
  const { on } = useTouches();
  return on.has("panorama") ? <PanoramaStrip /> : null;
}
