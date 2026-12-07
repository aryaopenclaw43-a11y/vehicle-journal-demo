"use client";

import { useEffect } from "react";

import { motionAllowed } from "@/lib/motion-pref";

/** One delegated listener for the card spotlight: sets --cx and --cy on the .fx card under the mouse. */
export function PointerFx() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let id = 0;
    let tilted: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const card = (e.target as HTMLElement | null)?.closest?.(".fx") as HTMLElement | null;
      if (!card) return;
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--cx", `${e.clientX - r.left}px`);
        card.style.setProperty("--cy", `${e.clientY - r.top}px`);
        // L2: a card leans at most 2 degrees toward the pointer. Not cards with a form in them, and not the hero,
        // which has its own tilt. The light edge above follows the pointer too.
        if (!motionAllowed() || card.closest("[data-tilt-own]") || card.querySelector("form, input, textarea, select, [contenteditable]")) return;
        const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
        const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
        card.style.transform = `perspective(900px) rotateX(${(-ny * 2).toFixed(2)}deg) rotateY(${(nx * 2).toFixed(2)}deg)`;
        tilted = card;
      });
    };
    const leave = (e: PointerEvent) => {
      const to = (e.relatedTarget as HTMLElement | null)?.closest?.(".fx");
      if (tilted && tilted !== to) {
        tilted.style.transform = "";
        tilted = null;
      }
    };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", leave, { passive: true });
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
      cancelAnimationFrame(id);
    };
  }, []);
  return null;
}
