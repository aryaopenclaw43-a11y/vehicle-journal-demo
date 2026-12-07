"use client";

import { useEffect, useState } from "react";

import { useCar } from "@/components/views/use-car";
import { useMotionAllowed } from "@/lib/motion-pref";
import { sunTimes } from "@/lib/sun";
import type { CarSnapshot } from "@/server/snapshot";

type Sky = "clear" | "cloud" | "rain" | "snow";
const r = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Glass roof (work order 8, item 102): lying back and looking up through the glass roof. The frame is drawn in SVG; through the glass is a generated sky picture chosen
 * from the real hour (sunrise and sunset from the date) and today's forecast: the overcast picture for rain and cloud, snow settling on the glass while it snows and the
 * car is parked, drops beading while it rains, and stars at night. The sky pictures are illustrations (see the asset log); the weather and the hour are real.
 */
export function GlassRoof({ snapshot, sky }: { snapshot: CarSnapshot; sky: Sky }) {
  const car = useCar(snapshot);
  const motion = useMotionAllowed();
  const [phase, setPhase] = useState<"day" | "dusk" | "night" | null>(null);
  useEffect(() => {
    const work = () => {
      const now = new Date();
      const sun = sunTimes(now);
      if (!sun) return setPhase("day");
      const t = now.getTime();
      const hour = 3_600_000;
      if (t >= sun.sunrise.getTime() + hour && t <= sun.sunset.getTime() - hour) setPhase("day");
      else if (t >= sun.sunrise.getTime() - hour && t <= sun.sunset.getTime() + hour) setPhase("dusk");
      else setPhase("night");
    };
    work();
    const id = window.setInterval(work, 60_000);
    return () => window.clearInterval(id);
  }, []);
  if (!phase) return <div className="mx-auto aspect-[16/9] w-full max-w-4xl" aria-hidden="true" />;
  const picture =
    sky === "rain" || sky === "snow"
      ? "overcast-rain"
      : phase === "night"
        ? "night-stars"
        : phase === "dusk"
          ? "dusk"
          : sky === "cloud"
            ? "overcast-rain"
            : "clear-day";
  const url =
    picture === "overcast-rain"
      ? "/views/skies/sky-overcast-rain-1920.webp"
      : `/views/skies/sky-${picture === "clear-day" ? "clear-day" : picture}-1920.webp`;
  const parked = !car.driving;
  const snowing = sky === "snow" && parked;
  const raining = sky === "rain";
  const stars = phase === "night" && sky !== "rain" && sky !== "snow";
  const words = `${phase === "night" ? "Night" : phase === "dusk" ? "Dusk" : "Day"}, ${sky === "clear" ? "clear" : sky === "cloud" ? "cloudy" : sky === "rain" ? "rain" : "snow"}${snowing ? ", snow settling on the glass" : sky === "snow" ? ", snow (not settling while the car moves)" : ""}.`;
  return (
    <div className="mx-auto grid max-w-4xl gap-2">
      <h2 className="t-serif text-center text-3xl">Glass roof</h2>
      <div
        className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-black"
        role="img"
        aria-label={`Looking up through the glass roof. ${words}`}
      >
        <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
        {stars &&
          Array.from({ length: 40 }, (_, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-white"
              style={{
                left: `${r(i, 1) * 100}%`,
                top: `${r(i, 2) * 100}%`,
                width: 1 + r(i, 3) * 2,
                height: 1 + r(i, 3) * 2,
                opacity: 0.4 + r(i, 4) * 0.5,
              }}
            />
          ))}
        {raining &&
          Array.from({ length: 36 }, (_, i) => (
            <span
              key={i}
              className="absolute rounded-full"
              style={{
                left: `${r(i, 5) * 100}%`,
                top: `${r(i, 6) * 100}%`,
                width: 6 + r(i, 7) * 10,
                height: 6 + r(i, 7) * 10,
                background: "radial-gradient(circle at 35% 30%, #ffffffcc, #ffffff22 60%, transparent 70%)",
                boxShadow: "inset 0 -2px 3px #00000033",
              }}
            />
          ))}
        {snowing && (
          <div
            className="absolute inset-x-0 bottom-0 h-1/4"
            style={{ background: "linear-gradient(transparent, #ffffffcc)" }}
          />
        )}
        {snowing &&
          Array.from({ length: 30 }, (_, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-white"
              style={{
                left: `${r(i, 8) * 100}%`,
                top: `${r(i, 9) * 100}%`,
                width: 3 + r(i, 10) * 4,
                height: 3 + r(i, 10) * 4,
                opacity: 0.8,
                animation: motion ? `roof-snow ${6 + r(i, 11) * 6}s linear ${-r(i, 12) * 10}s infinite` : undefined,
              }}
            />
          ))}
        <svg
          viewBox="0 0 160 90"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full"
          aria-hidden="true"
        >
          <path d="M0 0 H160 V90 H0 Z M12 8 Q80 -2 148 8 L152 82 Q80 90 8 82 Z" fill="#06070a" fillRule="evenodd" />
          <path d="M80 4 V86" stroke="#06070a" strokeWidth="2.2" />
          <path d="M12 8 Q80 -2 148 8 L152 82 Q80 90 8 82 Z" fill="none" stroke="#2a2d36" strokeWidth="0.8" />
        </svg>
        <style>{`@keyframes roof-snow{from{transform:translateY(-6px)}to{transform:translateY(22px)}}html[data-motion="off"] .roof-x{animation:none}`}</style>
      </div>
      <p className="t-footnote text-center text-text-2">
        {words} The sky is an illustration chosen from the real hour and today&apos;s forecast.{" "}
        {car.live ? "" : "Car state is the last saved reading."}
      </p>
    </div>
  );
}
