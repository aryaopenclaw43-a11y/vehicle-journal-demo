"use client";

import { useEffect, useRef, useState } from "react";

import { useDiscreet } from "@/lib/motion-pref";

type Arrival = { id: string; season: string; mark: string; day: string; temp: number; km: number; drives: number };
const SEEN = "journal.seasonSeen";

function seen(id: string): boolean {
  try {
    return (localStorage.getItem(SEEN) ?? "").split(",").includes(id);
  } catch {
    return false;
  }
}
function remember(id: string) {
  try {
    const all = (localStorage.getItem(SEEN) ?? "").split(",").filter(Boolean);
    if (!all.includes(id)) localStorage.setItem(SEEN, [...all, id].slice(-12).join(","));
  } catch {
    /* The card may show again next visit; nothing else depends on this. */
  }
}

/**
 * Season arrival card (work order 8, item 148, a Touch): once per season, a full-screen card with that day's facts. One tap, Escape or the button closes it,
 * and it is remembered in this browser. It reads only recorded drive temperatures, so it says "first recorded day". Hidden in Privacy (it shows distances).
 */
export function SeasonCard() {
  const discreet = useDiscreet();
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/season", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((a: Arrival | null) => live && a && !seen(a.id) && setArrival(a))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const close = () => {
    if (arrival) remember(arrival.id);
    setArrival(null);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: close only reads the current arrival, which is in the list.
  useEffect(() => {
    if (!arrival) return;
    button.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // biome-ignore lint/correctness/useExhaustiveDependencies: close only reads the current arrival, which is in the list.
  }, [arrival]);
  if (!arrival || discreet) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${arrival.season} has arrived`}
      className="fixed inset-0 z-[85] grid place-items-center bg-black/90 p-6 text-center text-white"
      onClick={close}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <div className="max-w-md">
        <p className="t-serif text-5xl sm:text-6xl">{arrival.season} has arrived</p>
        <p className="mt-4 text-lg">
          The first recorded day {arrival.mark} was {arrival.day}: an average of {arrival.temp} °C over {arrival.drives}{" "}
          {arrival.drives === 1 ? "drive" : "drives"} and {arrival.km} km.
        </p>
        <button
          ref={button}
          type="button"
          className="mt-8 min-h-11 rounded-full border border-white/40 px-6"
          onClick={close}
        >
          Close
        </button>
      </div>
    </div>
  );
}
