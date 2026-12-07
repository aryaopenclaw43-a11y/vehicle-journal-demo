import Link from "next/link";

import { IllustrationClip } from "@/components/views/illustration-clip";
import { photoScenes } from "@/lib/scenes";
import type { CarSnapshot } from "@/server/snapshot";
import type { Chapter, getStory } from "@/server/story-life";

import { StoryCount, StoryEnding, StoryPhotos, StoryPlayback, StoryQuote, StoryTrail } from "./controls";
import { SpineLine } from "./spine";

const SEASON_SCENE = {
  spring: "spring",
  summer: "boreal-lake",
  autumn: "autumn-tunnel",
  winter: "snowy-clearing",
} satisfies Record<Chapter["season"], string>;

function ChapterScene({ season }: { season: Chapter["season"] }) {
  const scene = photoScenes.find(({ id }) => id === SEASON_SCENE[season]);
  if (!scene) return null;
  return <IllustrationClip poster={scene.still.large} smallPoster={scene.still.small}
    alt={`Illustration: ${scene.label}`} clip={scene.video} label={`the ${season} scene`}
    caption="Seasonal illustration. This scene is not a record of a drive." />;
}

/** Recorded chapters with optional motion from existing illustrations. */
export function StoryView({ chapters, first, totalKm, totalDrives, spine, next, saved }: Awaited<ReturnType<typeof getStory>> & { saved: CarSnapshot["saved"] }) {
  if (!chapters.length) return <p className="t-subhead text-text-2">No recorded drives yet, so there is no story to tell.</p>;
  const nav = [...chapters].reverse();
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-8">
      <header className="text-center">
        <h2 className="t-serif text-4xl sm:text-5xl">The Story</h2>
        <p className="t-subhead mt-2 text-text-2">
          From {first} to today: {totalDrives.toLocaleString("en-CA")} recorded drives, {Math.round(totalKm).toLocaleString("en-CA")} km.
        </p>
        <nav aria-label="Chapters" className="mt-3 flex flex-wrap justify-center gap-2">
          {nav.map((c) => (
            <a key={c.id} href={`#${c.id}`} className="press min-h-11 rounded-full border px-3 py-2 text-sm">
              {c.title}
            </a>
          ))}
        </nav>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <StoryPlayback />
          <Link href="/?view=landscape" className="press inline-flex min-h-11 items-center rounded-full border px-3 text-sm">Year as a landscape</Link>
          <Link href="/print" className="press inline-flex min-h-11 items-center rounded-full border px-3 text-sm">Print a year book</Link>
        </div>
      </header>
      {spine ? <SpineLine spine={spine} /> : null}
      {chapters.map((c) => (
        <section key={c.id} id={c.id} aria-label={c.title} className="scroll-mt-20 border-t pt-6">
          <p className="text-xs tracking-[0.18em] text-text-3 uppercase">{c.season}</p>
          <h3 className="t-serif text-3xl">{c.title}</h3>
          <p className="t-subhead mt-1 text-text-2">
            {c.drives === 0 ? "A quiet season." : `${c.drives} ${c.drives === 1 ? "drive" : "drives"}, ${Math.round(c.km).toLocaleString("en-CA")} km, ${c.hours.toFixed(c.hours < 10 ? 1 : 0)} hours at the wheel.`}
          </p>
          {(c.drives > 0 || c.moments.length > 0 || c.photos.length > 0) && <div className="story-scene mt-4"><ChapterScene season={c.season} /></div>}
          <StoryPhotos photos={c.photos} />
          <ul className="mt-4 grid grid-cols-3 gap-2 text-center" aria-label="Month totals">
            {c.months.slice(0, 3).map((m) => (
              <li key={m.label} className="rounded-xl border bg-surface-1 px-2 py-3">
                <span className="t-serif block text-2xl"><StoryCount value={Math.round(m.km)} /></span>
                <span className="t-footnote text-text-2">km in {m.label}</span>
              </li>
            ))}
          </ul>
          {c.moments.length ? (
            <ul className="mt-4 grid gap-3">
              {c.moments.map((m) => (
                <li key={m.id} className={`flex items-center gap-3 border-l-2 pl-3 ${m.medal ? "border-champagne" : "border-separator"}`}>
                  {m.driveId && <StoryTrail driveId={m.driveId} />}
                  <div className="min-w-0">
                    <p className="font-medium">{m.href ? <Link href={m.href} className="inline-flex min-h-11 items-center hover:underline">{m.title}</Link> : m.title}</p>
                    <p className="t-subhead text-text-2" data-private>{m.at.toLocaleDateString("en-CA", { timeZone: "UTC", dateStyle: "medium" })}{m.detail && ` · ${m.detail}`}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {c.diary && <StoryQuote {...c.diary} />}
        </section>
      ))}
      <StoryEnding saved={saved} next={next} />
    </div>
  );
}
