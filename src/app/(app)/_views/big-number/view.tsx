"use client";

import { useFeed } from "@/components/live/feed-status";
import { useCar } from "@/components/views/use-car";
import { useMotionAllowed } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

/**
 * The Big Number (work order 8, item 99, first version): the battery percent fills the screen in enormous type, with the state word and range small beneath.
 * While charging the digits are lit from the bottom up to the real percent (green); it breathes only with motion on.
 * Not built: the current Scene photo or clip showing through the digits.
 */
export function BigNumberView({ snapshot }: { snapshot: CarSnapshot }) {
  const feed = useFeed();
  const reachable = feed.kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const motion = useMotionAllowed();
  const pct = car.battery == null ? null : Math.round(car.battery);
  const fill = pct ?? 0;
  const word = car.charging ? "Charging" : car.driving ? "Driving" : (car.state ?? "Status unavailable");
  return (
    <section className="grid min-h-[70dvh] place-items-center text-center" aria-label="Battery">
      <div>
        <p
          className={`t-serif big-battery-value select-none ${car.charging && motion ? "animate-pulse" : ""}`}
          style={{
            backgroundImage: `linear-gradient(to top, ${car.charging ? "var(--good)" : "var(--accent)"} ${fill}%, rgba(255,255,255,0.14) ${fill}%)`,
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          {pct ?? "–"}
          {pct != null && <span className="text-[0.4em]">%</span>}
        </p>
        <p className="t-title-2 mt-2 capitalize">{word}</p>
        <p className="t-subhead text-text-2" data-private>
          {car.range == null ? "Range unavailable" : `${Math.round(car.range)} km of range`}
        </p>
        <p className="t-footnote mt-2 text-text-2">{pct == null ? "No battery reading yet" : feed.kind === "saved" ? feed.text : reachable ? "Live battery reading" : "Saved battery reading"}</p>
      </div>
    </section>
  );
}
