"use client";

import { type RefObject, useEffect, useState } from "react";

/**
 * Width, in chart units, for an SVG chart drawn at 1 unit = 1 screen pixel. A fixed 640-unit chart shrinks to about 60%
 * on a phone, which turns 12 px labels into 7 px ones. Reading the real width keeps text at its true size.
 */
export function useChartWidth(ref: RefObject<Element | null>, max = 640, min = 300) {
  const [w, setW] = useState(max);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const cw = el.getBoundingClientRect().width;
      if (cw) setW(Math.round(Math.min(max, Math.max(min, cw))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, max, min]);
  return w;
}
