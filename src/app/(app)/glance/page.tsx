import Link from "next/link";
import type { Metadata } from "next";

import { getGlance } from "@/server/car-glance";

import { GlancePanel } from "./panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Glance" };

/** A tiny page for a watch browser or a wall tablet: battery, range and one line. No location, no money. */
export default async function GlancePage() {
  const g = await getGlance().catch(() => null);
  if (!g) return <section className="grid gap-3"><h1 className="t-title-2">Glance</h1><p>No reading yet.</p><Link href="/?view=today" className="text-champagne">Back to Today</Link></section>;
  return <GlancePanel saved={g} />;
}
