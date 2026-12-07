import type { Metadata } from "next";

import { Images } from "lucide-react";

import { EmptyState, InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { read } from "@/server/db";
import { localDay } from "@/server/drive-data";

import { AlbumGrid } from "./_grid";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Albums" };

export default async function AlbumsPage() {
  const rows = await read<{ id: number; drive_id: number; filename: string; start_date: Date }>(
    `select p.id, p.drive_id, p.filename, d.start_date from journal.drive_photos p join drives d on d.id = p.drive_id order by d.start_date desc, p.id`,
  ).catch(() => []);
  const days = new Map<string, { label: string; photos: { id: number; drive: number; file: string }[] }>();
  for (const r of rows) {
    const k = localDay(r.start_date);
    const e = days.get(k) ?? { label: new Date(`${k}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }), photos: [] };
    e.photos.push({ id: r.id, drive: r.drive_id, file: r.filename });
    days.set(k, e);
  }
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Albums"
        info={
          <InfoButton title="Albums">
            <p>Photos you added to drives, grouped by day. Open a drive to see its album pinned at the start of the trail. The pin does not show where each photo was taken. Photos stay on this PC and are hidden in Privacy mode.</p>
          </InfoButton>
        }
      />
      {days.size === 0 ? <EmptyState icon={Images}>No drive photos yet. Add one from a drive&apos;s page.</EmptyState> : <AlbumGrid days={[...days].map(([day, v]) => ({ day, ...v }))} />}
    </div>
  );
}
