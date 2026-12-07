"use client";

import { useEffect } from "react";

import { useRouter } from "next/navigation";

import { motionAllowed } from "@/lib/motion-pref";

type VT = { finished: Promise<void> };
type Doc = Document & { startViewTransition?: (cb: () => Promise<void> | void) => VT };

/**
 * G4 (15): shared-element travel. Where the browser supports View Transitions and motion is allowed, three trips glide the
 * same object across the page change instead of cross-fading: the car from the Home stage into the X-Ray page, a drive row
 * into its detail page, and a dial into the Money page. The destination elements carry a fixed `view-transition-name`
 * (car, drive, dial); the matching source is named just before the trip and unnamed after it. Anywhere else, or with
 * motion off, the link behaves as before.
 */
export function TravelNav() {
  const router = useRouter();
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const doc = document as Doc;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!doc.startViewTransition || !motionAllowed()) return;
      const a = (e.target as Element | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target || a.origin !== location.origin) return;
      const from = location.pathname;
      const to = a.pathname;
      let source: HTMLElement | null = null;
      let name = "";
      if (from === "/" && to === "/car") {
        source = document.querySelector<HTMLElement>(".hero-car");
        name = "car";
      } else if (from === "/drives" && /^\/drives\/\d+$/.test(to)) {
        source = a.closest<HTMLElement>("li, tr, article") ?? a;
        name = "drive";
      } else if (to === "/money" && from !== "/money") {
        source = a.closest<HTMLElement>("section, figure") ?? null;
        name = "dial";
      }
      if (!source || !name) return;
      e.preventDefault();
      e.stopPropagation();
      source.style.viewTransitionName = name;
      const t = doc.startViewTransition(
        () =>
          new Promise<void>((done) => {
            router.push(a.pathname + a.search);
            const t0 = performance.now();
            const poll = window.setInterval(() => {
              if (location.pathname === to || performance.now() - t0 > 1500) {
                window.clearInterval(poll);
                window.setTimeout(done, 60);
              }
            }, 20);
          }),
      );
      void t.finished.finally(() => {
        if (source) source.style.viewTransitionName = "";
      });
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [router]);
  return null;
}
