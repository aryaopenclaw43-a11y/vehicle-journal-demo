import type { Metadata } from "next";
import { cookies } from "next/headers";

import { today } from "@/server/journal-data";
import { getMonthRecap, getRecapPhotos } from "@/server/recap";

import { RecapFilm } from "./_film";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Monthly recap" };

/** G2 (5): "Your October", a full-screen swipeable story. The month defaults to the one that just ended. */
export default async function RecapPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const [sp, jar] = await Promise.all([searchParams, cookies()]);
  const now = today();
  const prev = new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 2, 15)).toISOString().slice(0, 7);
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : prev;
  const [r, photos] = await Promise.all([
    getMonthRecap(month), jar.get("demo")?.value === "1" ? [] : getRecapPhotos(month).catch(() => []),
  ]);
  return <RecapFilm r={r} photos={photos} />;
}
