"use client";

import { PosterButtons } from "@/components/poster-buttons";

export function FilmPoster({ month, label, title, credits, scene, sceneLabel }: {
  month: string; label: string; title: string; credits: string[]; scene?: string; sceneLabel?: string;
}) {
  return <div className="grid justify-items-center gap-3">
    <figure className="relative isolate grid aspect-[3/4] w-full max-w-md content-between overflow-hidden rounded-xl border bg-[#08090b] p-[7%] text-center text-[#fff6e1]" aria-label="Film poster preview">
      {scene && (
        // biome-ignore lint/performance/noImgElement: approved local poster artwork is also used in the canvas export.
        <img src={scene} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      )}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(#08090bf0,#08090b12_33%,#08090b24_66%,#08090bf7)]" />
      <div>
        <h2 className="t-serif text-2xl font-semibold sm:text-4xl">{title}</h2>
        <p className="mt-2 text-sm">{label}</p>
      </div>
      <ul className="text-sm font-medium sm:text-base">{credits.map((credit) => <li key={credit}>{credit}</li>)}</ul>
    </figure>
    {sceneLabel && <p className="text-sm text-text-2">Scene illustration · {sceneLabel}</p>}
    <PosterButtons name={`film-poster-${month}`} build={async () => ({ title, sub: label, lines: credits, scene })} />
  </div>;
}
