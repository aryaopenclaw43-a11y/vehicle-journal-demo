"use client";

import { useEffect, useState } from "react";

import { History } from "lucide-react";

import { useFeed } from "@/components/live/feed-status";
import { useTouches } from "@/lib/touches";

type WindowOverlay = EventTarget & { visible: boolean; getTitlebarAreaRect(): DOMRect };

export function WindowTitleBar({ rewind }: { rewind?: string }) {
  const [area, setArea] = useState<DOMRect | null>(null);
  const { on } = useTouches();
  const feed = useFeed();

  useEffect(() => {
    const overlay = (navigator as Navigator & { windowControlsOverlay?: WindowOverlay }).windowControlsOverlay;
    if (!overlay) return;
    const root = document.documentElement;
    const sync = () => {
      const rect = overlay.visible ? overlay.getTitlebarAreaRect() : null;
      setArea(rect);
      if (rect && rect.height > 0) root.style.setProperty("--journal-caption-offset", `${rect.y + rect.height}px`);
      else root.style.removeProperty("--journal-caption-offset");
    };
    sync();
    overlay.addEventListener("geometrychange", sync);
    return () => { overlay.removeEventListener("geometrychange", sync); root.style.removeProperty("--journal-caption-offset"); };
  }, []);

  if (!area || area.width < 1 || area.height < 1) return null;
  const contents = on.has("own-title-bar") && area.width >= 166;
  return (
    <div className="journal-window-caption" data-window-caption style={{ top: area.y, left: area.x, width: area.width, height: area.height }}>
      {contents && <>
        {area.width >= 360 && <span className="truncate font-semibold">Model 3 Journal</span>}
        <span className="ml-auto truncate text-text-2">{feed.chip}</span>
        <button type="button" aria-label="Rewind from title bar" onClick={() => window.dispatchEvent(new Event("journal-open-rewind"))}>
          <History size={15} aria-hidden="true" />{rewind && area.width >= 290 ? rewind : "Rewind"}
        </button>
      </>}
    </div>
  );
}
