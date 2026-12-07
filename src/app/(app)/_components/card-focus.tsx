"use client";

import { useEffect } from "react";

import { toast } from "@/lib/toast";
import { PANEL_FULLSCREEN } from "./workspace-panel";

export const FOCUS_CARD = "journal-focus-card";

export function CardFocus() {
  useEffect(() => {
    let last: HTMLElement | null = null;
    const cardOf = (node: EventTarget | null) => node instanceof Element ? node.closest<HTMLElement>("[data-focus-card]") : null;
    const remember = (event: Event) => { last = cardOf(event.target) ?? last; };
    const open = (card: HTMLElement | null) => {
      if (!card?.isConnected) { toast.info("Focus or tap a card first."); return; }
      const workspace = card.closest<HTMLElement>("[data-workspace-panel]");
      if (workspace) {
        workspace.dispatchEvent(new Event(PANEL_FULLSCREEN));
        return;
      }
      if (!document.fullscreenEnabled || !card.requestFullscreen) { toast.info("This browser does not support focusing a card."); return; }
      if (document.fullscreenElement) return;
      void card.requestFullscreen().catch(() => toast.info("This card could not enter full screen."));
    };
    const command = () => open(last);
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== "f") return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest("input, textarea, select, [contenteditable], [role=dialog], [data-room-keys]") || document.pointerLockElement) return;
      const card = cardOf(target);
      if (!card) return;
      event.preventDefault();
      open(card);
    };
    document.addEventListener("focusin", remember);
    document.addEventListener("pointerdown", remember);
    document.addEventListener("keydown", key);
    window.addEventListener(FOCUS_CARD, command);
    return () => {
      document.removeEventListener("focusin", remember);
      document.removeEventListener("pointerdown", remember);
      document.removeEventListener("keydown", key);
      window.removeEventListener(FOCUS_CARD, command);
    };
  }, []);
  return null;
}
