"use client";

import { useEffect } from "react";

import { usePathname } from "next/navigation";

import { useMotionAllowed } from "@/lib/motion-pref";

/**
 * Pen-plotter charts (work order 8, item 146, a Touch): each chart line on the page draws once, as if by a moving pen, a short time after the page opens. Only open
 * lines with no fill and a visible stroke are drawn; bars, areas, maps and the car artwork are left alone. Nothing changes with motion off, and a line that
 * cannot be measured is left as it is. The data stays in the DOM the whole time, so reading and printing are unaffected.
 */
export function PenPlotter() {
  const path = usePathname();
  const motion = useMotionAllowed();
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page path is the trigger, lines draw again on every page change.
  useEffect(() => {
    if (!motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => {
      const lines = document.querySelectorAll<SVGGeometryElement>(
        "main svg[role='img'] polyline, main svg[role='img'] path",
      );
      for (const line of lines) {
        const stroke = line.getAttribute("stroke");
        const fill = line.getAttribute("fill");
        if (!stroke || stroke === "none" || (fill && fill !== "none")) continue;
        let length = 0;
        try {
          length = line.getTotalLength();
        } catch {
          continue;
        }
        if (!(length > 20) || length > 20_000) continue;
        line.animate(
          [
            { strokeDasharray: length, strokeDashoffset: length },
            { strokeDasharray: length, strokeDashoffset: 0 },
          ],
          {
            duration: Math.min(1800, 500 + length * 2),
            easing: "ease-out",
          },
        );
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [path, motion]);
  return null;
}
