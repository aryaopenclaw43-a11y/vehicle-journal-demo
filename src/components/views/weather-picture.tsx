"use client";

import { useId } from "react";

import { useTouches } from "@/lib/touches";

type Weather = "clear" | "cloud" | "rain" | "snow";

export function WeatherPicture({
  weather,
  day,
  frost,
  fog,
  dawn,
  dusk,
  glass,
  room,
}: {
  weather: Weather;
  day: boolean;
  frost: boolean;
  fog?: boolean;
  dawn?: boolean;
  dusk?: boolean;
  glass: string;
  room: "cabin" | "garage";
}) {
  const clipId = useId();
  const { on } = useTouches();
  if (!on.has("picture-weather")) return null;

  let overlay: string | undefined;
  if (weather === "snow") overlay = "ov4-snow";
  else if (frost) overlay = "ov3-glass-frost";
  else if (weather === "rain") overlay = room === "cabin" ? "ov2-water-drops" : "ov1-rain-streaks";
  else if (fog) overlay = "ov9-fog";
  else if (weather === "clear" && dusk) overlay = "ov8-warm-light-leak";
  else if (weather === "clear" && dawn) overlay = "ov7-lens-flare";
  else if (day && weather === "clear") overlay = room === "cabin" ? "ov6-sun-rays" : "ov5-dust";
  if (!overlay) return null;

  const src = `/views/overlays/${overlay}`;
  // Weather stays on the glass. In clear daylight the light can fall across the room.
  const glassOnly = weather !== "clear" || frost || fog;
  return (
    <svg aria-hidden="true" viewBox="0 0 1344 752" className="pointer-events-none absolute inset-0 size-full mix-blend-screen opacity-40">
      {glassOnly && <defs><clipPath id={clipId}><path d={glass} /></clipPath></defs>}
      <image href={`${src}-720.webp`} width="1344" height="752" preserveAspectRatio="xMidYMid slice" clipPath={glassOnly ? `url(#${clipId})` : undefined} />
    </svg>
  );
}
