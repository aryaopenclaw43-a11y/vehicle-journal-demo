import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { read } from "@/server/db";
import { getAllDrives } from "@/server/drive-data";
import { visitedPlaces } from "@/server/streets";
import { attachments, isPreviewPhoto } from "@/server/vault/attachments";

import { CorkboardMap } from "./map";

export const metadata: Metadata = { title: "Corkboard" };

export default async function CorkboardPage() {
  const header = <PageHeader title="Corkboard" actions={<Link href="/mind" className="inline-flex min-h-11 items-center text-champagne underline">Digital mind</Link>} />;
  if ((await cookies()).get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>The Corkboard is hidden in Demo.</p></div>;
  const [allPlaces, drives, files, marks] = await Promise.all([
    visitedPlaces().catch(() => []), getAllDrives().catch(() => []), attachments().catch(() => []),
    read<{ id: number; day: string; seconds: number; note: string }>(
      "select id, day::text, seconds, note from journal.bookmarks where deleted_at is null order by day desc, seconds desc limit 8",
    ).catch(() => []),
  ]);
  const selected = [...allPlaces].sort((a, b) => b.visits - a.visits).slice(0, 16);
  const x = selected.map(({ at }) => at[0]);
  const y = selected.map(({ at }) => at[1]);
  const originX = x.length ? (Math.min(...x) + Math.max(...x)) / 2 : 0;
  const originY = y.length ? (Math.min(...y) + Math.max(...y)) / 2 : 0;
  const scaleLon = Math.cos(originY * Math.PI / 180);
  const scale = x.length ? Math.min(660 / Math.max((Math.max(...x) - Math.min(...x)) * scaleLon, 0.001),
    270 / Math.max(Math.max(...y) - Math.min(...y), 0.001)) : 1;
  const pins = selected.map(({ name, at, visits }) => ({
    name, visits, x: 420 + (at[0] - originX) * scaleLon * scale, y: 210 - (at[1] - originY) * scale,
    href: `/drives/places?place=${encodeURIComponent(name.split(",")[0])}`,
  }));
  const byName = new Map(pins.map((pin) => [pin.name, pin]));
  const edges = new Map<string, { from: typeof pins[number]; to: typeof pins[number]; count: number }>();
  for (const drive of drives) {
    const from = byName.get(drive.from ?? "");
    const to = byName.get(drive.to ?? "");
    if (!from || !to || from === to) continue;
    const key = JSON.stringify([from.name, to.name].sort());
    const edge = edges.get(key) ?? { from, to, count: 0 };
    edge.count += 1;
    edges.set(key, edge);
  }
  const photos = files.filter(isPreviewPhoto).slice(-8).reverse();
  const postcards = files.filter((file) => file.mime === "application/pdf" && file.caption.startsWith("Postcard for ")).slice(-8).reverse();
  return <div className="grid gap-4">{header}<DiscreetPanel>
    {pins.length ? <CorkboardMap pins={pins} edges={[...edges.values()]} /> : <p>No named places have been recorded yet.</p>}
    <div className="grid gap-3 md:grid-cols-3">
      <section className="rounded-xl border bg-surface-1 p-4">
        <h2 className="t-headline">Photos</h2>
        {photos.length ? <ul className="mt-2 grid grid-cols-2 gap-2">
          {photos.map((photo) => <li key={photo.id}><a href={`/api/mind/files/${photo.id}`} className="grid gap-1 break-words text-sm text-champagne">
            {/* biome-ignore lint/performance/noImgElement: images are private local attachments. */}
            <img src={`/api/mind/files/${photo.id}`} alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
            <span>{photo.caption || photo.name}</span>
          </a></li>)}
        </ul> : <p className="mt-2 text-sm text-text-2">No photos in the Vault.</p>}
      </section>
      <section className="rounded-xl border bg-surface-1 p-4">
        <h2 className="t-headline">Postcards</h2>
        {postcards.length ? <ul>{postcards.map((card) => <li key={card.id}><a href={`/api/mind/files/${card.id}`} className="inline-flex min-h-11 items-center text-champagne underline">{card.caption}</a></li>)}</ul>
          : <Link href="/print/postcard" className="inline-flex min-h-11 items-center text-champagne underline">Make a postcard</Link>}
      </section>
      <section className="rounded-xl border bg-surface-1 p-4">
        <h2 className="t-headline">Bookmarks</h2>
        {marks.length ? <ul>{marks.map(({ id, day, seconds, note }) => <li key={id}><Link href={`/?day=${day}&t=${seconds}`} className="inline-flex min-h-11 items-center break-words text-champagne underline">{day} · {note || "Saved moment"}</Link></li>)}</ul>
          : <Link href="/mind/bookmarks" className="inline-flex min-h-11 items-center text-champagne underline">Time bookmarks</Link>}
      </section>
    </div>
  </DiscreetPanel></div>;
}
