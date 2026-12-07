"use client";

import { useEffect, useState } from "react";

import { useFeed } from "@/components/live/feed-status";
import { useLiveValue } from "@/components/live/live-provider";
import { num } from "@/lib/car";
import { cardWeather } from "@/lib/card-weather";
import { skyFor } from "@/lib/scenes";
import { useTouches } from "@/lib/touches";

const BRUSHED = "journal.snowBrushed";

export function CardWeather({ code }: { code: number | null }) {
  const { on } = useTouches();
  const [brushed, setBrushed] = useState<boolean | null>(null);
  const feed = useFeed();
  const outside = useLiveValue("outside_temp");
  useEffect(() => {
    try { setBrushed(sessionStorage.getItem(BRUSHED) === "1"); }
    catch { setBrushed(false); }
  }, []);
  const { snow, frost } = cardWeather({
    snowOn: on.has("snow-ledges"), snowForecast: code != null && skyFor(code) === "snow", brushed: brushed !== false,
    frostOn: on.has("frost-cards"), liveOutside: feed.kind === "live" ? num(outside) : null,
  });
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-snow-ledges", snow);
    root.toggleAttribute("data-frost-cards", frost);
    return () => { root.removeAttribute("data-snow-ledges"); root.removeAttribute("data-frost-cards"); };
  }, [snow, frost]);
  return snow ? <div className="mx-auto w-full max-w-[1120px] px-4 pt-2 md:px-8">
    <button type="button" className="min-h-11 rounded-full border px-4 text-sm" onClick={() => {
      setBrushed(true);
      try { sessionStorage.setItem(BRUSHED, "1"); } catch { /* Brushed state remains for this page. */ }
    }}>Brush snow off cards</button>
  </div> : null;
}
