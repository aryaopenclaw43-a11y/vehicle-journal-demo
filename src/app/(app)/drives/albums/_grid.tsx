"use client";

import Link from "next/link";

import { Card } from "@/components/kit";
import { useDiscreet } from "@/lib/motion-pref";

export function AlbumGrid({ days }: { days: { day: string; label: string; photos: { id: number; drive: number; file: string }[] }[] }) {
  const privacy = useDiscreet();
  if (privacy) return <Card><p className="t-subhead text-text-2">Albums are hidden in privacy mode.</p></Card>;
  return (
    <div className="grid gap-4">
      {days.map((d) => (
        <Card key={d.day} title={d.label} subtitle={`${d.photos.length} ${d.photos.length === 1 ? "photo" : "photos"}`}>
          <ul className="flex flex-wrap gap-3">
            {d.photos.map((p) => (
              <li key={p.id}>
                <Link href={`/drives/${p.drive}`} aria-label={`Open the drive for this photo from ${d.label}`} className="press block">
                  {/* biome-ignore lint/performance/noImgElement: private photo served by this app */}
                  <img src={`/api/photos/drive/${p.file}`} alt={`Saved from ${d.label}`} loading="lazy" className="size-28 rounded-[14px] object-cover" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
