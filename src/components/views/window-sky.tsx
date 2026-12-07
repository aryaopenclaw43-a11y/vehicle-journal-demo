"use client";

import { type CSSProperties, useId } from "react";

import { type ClipPlayback, ClipLayer } from "./clip-layer";

const skies = {
  day: { name: "clear-day", playback: "fade-loop" },
  rain: { name: "rain", playback: "loop" },
  snow: { name: "snow", playback: "loop" },
  dusk: { name: "dusk", playback: "fade-loop" },
} satisfies Record<string, { name: string; playback: ClipPlayback }>;

export type WindowWeather = "clear" | "cloud" | "rain" | "snow";

export function WindowSky({ weather, day, dusk, glass, width, height, style }: {
  weather: WindowWeather;
  day: boolean;
  dusk: boolean;
  glass?: string;
  width?: number;
  height?: number;
  style?: CSSProperties;
}) {
  const id = useId();
  const sky = weather === "rain" || weather === "snow" ? skies[weather] : dusk ? skies.dusk : day && weather === "clear" ? skies.day : null;
  if (!sky) return null;
  const base = `/views/cabin/clips/v24-sky-${sky.name}`;
  const mask = glass && width && height;
  return (
    <>
      {mask ? (
        <svg aria-hidden="true" className="absolute size-0">
          <clipPath id={id} clipPathUnits="objectBoundingBox">
            <path d={glass} transform={`scale(${1 / width} ${1 / height})`} />
          </clipPath>
        </svg>
      ) : null}
      <ClipLayer poster={`${base}-poster.webp`} alt="" clip={`${base}-1280.mp4`} playback={sky.playback} style={mask ? { ...style, clipPath: `url(#${id})` } : style} />
    </>
  );
}
