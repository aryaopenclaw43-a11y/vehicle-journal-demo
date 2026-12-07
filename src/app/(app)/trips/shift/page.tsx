import type { Metadata } from "next";
import Link from "next/link";

import { getSettings } from "@/server/journal-data";
import { driveReason } from "@/server/motivation";
import { pickTiles } from "@/server/map-tiles";
import { getShiftScreen } from "@/server/shift";

import { ShiftScreen } from "./_screen";
import { MeterPreview } from "../../_components/meter-preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shift" };

export default async function ShiftPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const sp = await searchParams;
  const [data, settings] = await Promise.all([getShiftScreen(), getSettings().catch(() => ({}) as Awaited<ReturnType<typeof getSettings>>)]);
  const reason = await driveReason(settings).catch(() => null);
  const tiles = pickTiles(settings);
  const preview = sp.preview === "moving" || sp.preview === "asleep" || sp.preview === "nospeed" ? sp.preview : null;
  return <div className="grid min-w-0 gap-3">
    <ShiftScreen data={data} reason={reason} tiles={tiles === "osm" ? "local" : tiles} preview={preview} />
    <Link href="/trips/earnings/game-plan" className="inline-flex min-h-11 items-center text-champagne">Shift game plan</Link>
    <details><summary className="min-h-11 cursor-pointer py-2">The Meter</summary><MeterPreview /></details>
  </div>;
}
