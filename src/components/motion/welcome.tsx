"use client";

import { useEffect } from "react";

/**
 * L1: the welcome moment plays on the first load of a session only. The server turned it on for this first paint
 * (no "welcomed" cookie yet, so there is no flash). Here we remember that in a session cookie, and switch the flag off
 * again once the animation has finished, so going back to Home later in the same visit never replays it.
 *
 * G1 (2), the headlight signature: during that moment a black cover shows two lines of light drawing in, then lifts as the
 * stage lights and cards arrive. It lasts 1.6 s at most and any tap skips it. It is plain CSS and is not shown at all with
 * reduced motion or Background motion off.
 */
export function Welcome() {
  useEffect(() => {
    document.cookie = "welcomed=1; Path=/; SameSite=Strict";
    const t = window.setTimeout(() => {
      delete document.documentElement.dataset.welcome;
    }, 1700);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div
      aria-hidden="true"
      className="hl-sig"
      onPointerDown={() => {
        delete document.documentElement.dataset.welcome;
      }}
    >
      <i className="hl-line hl-left" />
      <i className="hl-line hl-right" />
    </div>
  );
}
