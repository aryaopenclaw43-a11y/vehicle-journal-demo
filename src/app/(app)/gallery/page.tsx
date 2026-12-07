import Link from "next/link";

import { photoScenes } from "@/lib/scenes";

const exhibits = ["boreal-lake", "autumn-tunnel", "frozen-lake", "prairie-rain", "bridge-gold", "wheat-sunrise"];

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ work?: string }> }) {
  const { work } = await searchParams;
  const scenes = exhibits.flatMap((id) => photoScenes.find((scene) => scene.id === id) ?? []);
  const index = Math.max(0, scenes.findIndex((scene) => scene.id === work));
  const scene = scenes[index];
  return (
    <div className="mx-auto grid max-w-4xl gap-5">
      <header>
        <h1 className="t-serif text-4xl">The Gallery</h1>
        <p className="mt-2 text-text-2">Illustrations used in the Journal. For drive photos, open Albums.</p>
        <nav aria-label="Other collections" className="mt-2 flex flex-wrap gap-3">
          <Link href="/drives/albums" className="inline-flex min-h-11 items-center rounded-full border px-4">Albums</Link>
          <Link href="/front-page/archive" className="inline-flex min-h-11 items-center rounded-full border px-4">Back issues</Link>
          <Link href="/gallery/film-posters" className="inline-flex min-h-11 items-center rounded-full border px-4">Monthly film posters</Link>
        </nav>
      </header>
      <figure className="overflow-hidden rounded-2xl border bg-surface-1">
        {/* biome-ignore lint/performance/noImgElement: accepted local art with responsive copies */}
        <img src={scene.still.small} srcSet={`${scene.still.small} 960w, ${scene.still.large} 1920w`}
          sizes="(min-width: 896px) 896px, 100vw" alt={scene.label} className="aspect-video w-full object-cover" />
        <figcaption className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><h2 className="t-headline">{scene.label}</h2><p className="text-sm text-text-2">Generated illustration · {index + 1} of {scenes.length}</p></div>
          <nav className="flex gap-2" aria-label="Browse illustrations">
            <Link href={`/gallery?work=${scenes[(index + scenes.length - 1) % scenes.length].id}`} className="inline-flex min-h-11 items-center rounded-lg border px-3">Previous</Link>
            <Link href={`/gallery?work=${scenes[(index + 1) % scenes.length].id}`} className="inline-flex min-h-11 items-center rounded-lg border px-3">Next</Link>
          </nav>
        </figcaption>
      </figure>
      <nav aria-label="All illustrations"><ul className="grid gap-2 sm:grid-cols-3">
        {scenes.map((item) => <li key={item.id}><Link href={`/gallery?work=${item.id}`} aria-current={scene.id === item.id ? "page" : undefined}
          className="flex min-h-11 items-center rounded-lg border px-3 aria-current:border-champagne">{item.label}</Link></li>)}
      </ul></nav>
    </div>
  );
}
