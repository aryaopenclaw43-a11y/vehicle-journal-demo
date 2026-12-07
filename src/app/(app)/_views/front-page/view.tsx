"use client";

import Link from "next/link";

import { useFeed } from "@/components/live/feed-status";
import { useCar } from "@/components/views/use-car";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import type { CarSnapshot } from "@/server/snapshot";

import { composeFront } from "./compose";

/**
 * The Front Page (work order 7, R1, first version): the car's day as the cover of a quiet magazine. Typography carries it (serif, hairline rules, no cards, no glass).
 * The headline and stories come from `composeFront`, which uses only the shared snapshot. In Privacy and Hide amounts the money figures become dots.
 * The cover picture follows the headline; earlier issues are reconstructed from completed records.
 */
export function FrontPageView({ snapshot, sky, issue, dateLabel, day, distanceRecord }: { snapshot: CarSnapshot; sky: "clear" | "cloud" | "rain" | "snow"; issue: number | null; dateLabel: string; day: string; distanceRecord: string | null }) {
  const reachable = useFeed().kind === "live";
  const car = useCar(snapshot, { savedOnly: !reachable });
  const hide = useHideAmounts();
  const discreet = useDiscreet();
  const f = composeFront({ snapshot, hour: snapshot.nowLocalHour, outside: car.outside, battery: car.battery, range: car.range, charging: car.charging, driving: car.driving, sky, discreet, hide: hide || discreet, day, distanceRecord });
  return (
    <article className="mx-auto w-full max-w-4xl rounded-2xl border bg-surface-1 px-5 py-8 sm:px-10 sm:py-12" aria-label={`The Model 3 Journal, ${f.edition} edition`}>
      <header className="border-b-2 border-text-1 pb-3 text-center">
        <p className="t-serif text-3xl tracking-tight sm:text-5xl">The Model 3 Journal</p>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 text-xs tracking-[0.18em] text-text-2 uppercase">
          <span>{dateLabel}</span>
          {issue != null ? <span>Issue {issue.toLocaleString("en-CA")}</span> : null}
          <span>{f.edition} edition</span>
          <span>{sky === "clear" ? "Clear" : sky === "cloud" ? "Cloudy" : sky === "rain" ? "Rain" : "Snow"}</span>
        </p>
      </header>
      <figure className="mt-5 overflow-hidden rounded-xl border bg-black">
        <picture>
          {f.cover !== "new-record" && <source media="(max-width: 639px)" srcSet={`/views/covers/${f.cover}-portrait-450.webp 450w, /views/covers/${f.cover}-portrait-900.webp 900w`} sizes="100vw" />}
          {/* biome-ignore lint/performance/noImgElement: local generated cover art */}
          <img src={`/views/covers/${f.cover}-1600.webp`} srcSet={`/views/covers/${f.cover}-800.webp 800w, /views/covers/${f.cover}-1600.webp 1600w`} sizes="(min-width: 896px) 896px, 100vw" alt={`Cover art: ${f.coverLabel.toLowerCase()}`} decoding="async" className={f.cover === "new-record" ? "aspect-[4/5] w-full object-cover object-[72%_center] sm:aspect-[16/7] sm:object-center" : "aspect-[4/5] w-full object-cover sm:aspect-[16/7]"} />
        </picture>
        <figcaption className="t-footnote px-3 py-1.5 text-text-3">Cover art: {f.coverLabel.toLowerCase()}. A generated illustration.</figcaption>
      </figure>
      <section className="border-b py-8 text-center sm:py-12" aria-label="Headline">
        <h2 className="t-serif text-4xl leading-tight sm:text-6xl">{f.headline}</h2>
        <p className="t-serif mx-auto mt-3 max-w-xl text-lg text-text-2 sm:text-xl" data-private>{f.deck}</p>
        {!reachable ? <p className="t-footnote mt-3 text-text-3">Figures are the last saved ones (the car is not reporting live).</p> : null}
      </section>
      <section className="grid gap-6 border-b py-6 sm:grid-cols-3" aria-label="Stories">
        {f.stories.map((st) => (
          <Link key={st.label} href={st.href} className="group grid content-start gap-1 sm:border-r sm:pr-6 sm:last:border-r-0">
            <span className="text-xs tracking-[0.18em] text-text-3 uppercase">{st.label}</span>
            <span className="t-serif text-xl leading-snug group-hover:underline">{st.title}</span>
            <span className="t-subhead text-text-2" data-private>{st.text}</span>
            <span className="t-serif mt-1 text-3xl" data-private>{st.figure}</span>
          </Link>
        ))}
      </section>
      <aside className="grid gap-2 pt-5 sm:grid-cols-3" aria-label="In brief">
        {f.sidebar.map((x) => (
          <p key={x.label} className="text-sm text-text-2">
            <span className="block text-xs tracking-[0.18em] text-text-3 uppercase">{x.label}</span>
            {x.text}
          </p>
        ))}
      </aside>
      <Link href="/front-page/archive" className="mt-4 inline-flex min-h-11 items-center text-sm text-champagne">Browse back issues</Link>
    </article>
  );
}
