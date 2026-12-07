"use client";

import { useEffect, useLayoutEffect } from "react";

import { maskCurrency } from "@/lib/currency-mask";
import { endStaleDemo, readPrivacyReset, useDemo, useHideAmounts, usePrivacy, writeHideAmounts, writePrivacy } from "@/lib/motion-pref";

/** Screen-only mask. The rest of the app still uses its own privacy controls for private content. */
export function HideAmounts() {
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const demo = useDemo();
  const on = hide || privacy;

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!on && !demo && root.hasAttribute("data-privacy-starting")) return;
    root.classList.toggle("privacy", privacy || demo);
  }, [privacy, demo, on]);

  useEffect(() => {
    endStaleDemo();
    if (readPrivacyReset()) writePrivacy(false);
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!on) return;

    // The head script already holds the first paint. For later preference changes, hold the
    // next paint until the match ranges have been registered. A late stream can hydrate normally.
    root.setAttribute("data-privacy-starting", "");
    const stop = maskCurrency(document);
    if (stop) root.removeAttribute("data-privacy-starting");
    else root.setAttribute("data-privacy-fallback", "");
    return () => {
      stop?.();
      root.removeAttribute("data-privacy-starting");
      root.removeAttribute("data-privacy-fallback");
    };
  }, [on]);

  return (
    <aside className="currency-mask-fallback">
      <p>This browser can’t hide amounts on screen. Update the browser or turn off screen masking to continue.</p>
      <button type="button" className="mt-3 min-h-11 rounded-full border px-4" onClick={() => {
        writeHideAmounts(false);
        writePrivacy(false);
      }}>Turn off screen masking</button>
    </aside>
  );
}
