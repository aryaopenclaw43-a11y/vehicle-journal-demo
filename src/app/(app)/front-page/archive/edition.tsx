"use client";

import Link from "next/link";

import { Btn } from "@/components/kit";
import { useDiscreet, useHideAmounts } from "@/lib/motion-pref";
import type { StoredEdition } from "@/server/front-editions";

export function Edition({ issue }: { issue: StoredEdition }) {
  const discreet = useDiscreet();
  const hide = useHideAmounts();
  const page = discreet || hide ? issue.discreet : issue.original;
  return <section aria-label="Selected saved edition" className="grid gap-3 border-b pb-5">
    <p className="hidden print:block t-serif text-3xl">The Model 3 Journal</p>
    <p className="text-sm text-text-2">{issue.day} · {issue.edition} edition · Saved at publication</p>
    <h2 className="t-serif text-3xl">{page.headline}</h2>
    <p className="text-text-2">{page.deck}</p>
    <figure className="overflow-hidden rounded-xl border print:break-inside-avoid">
      {/* biome-ignore lint/performance/noImgElement: local cover illustration */}
      <img className="aspect-[16/7] w-full object-cover" src={`/views/covers/${page.cover}-800.webp`} alt={`Cover illustration of ${page.coverLabel.toLowerCase()}`} />
      <figcaption className="px-3 py-2 text-sm text-text-2">{page.coverLabel} · Generated illustration</figcaption>
    </figure>
    <ul className="grid gap-3 sm:grid-cols-3">
      {page.stories.map((story) => <li key={story.label} className="print:break-inside-avoid">
        <Link className="inline-flex min-h-11 items-center font-medium text-champagne" href={story.href}>{story.title}</Link>
        <p className="text-sm">{story.text}</p>
        <p className="t-headline">{story.figure}</p>
      </li>)}
    </ul>
    {page.sidebar.length ? <ul className="grid gap-2 border-t pt-3 sm:grid-cols-3">
      {page.sidebar.map((note) => <li key={note.label}><span className="font-medium">{note.label}</span><p className="text-sm">{note.text}</p></li>)}
    </ul> : null}
    <Btn className="justify-self-start print:hidden" onClick={() => window.print()}>Print or save as PDF</Btn>
  </section>;
}
