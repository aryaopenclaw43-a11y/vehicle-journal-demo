import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { getRecords, localDay } from "@/server/drive-data";
import { shownMilestones } from "@/server/milestones";

import { CardBinder, type CollectorCard } from "./binder";

export const metadata: Metadata = { title: "Collector cards" };

export default async function CollectorCards() {
  const jar = await cookies();
  const header = <PageHeader title="Collector cards" actions={<Link href="/drives/records" className="inline-flex min-h-11 items-center rounded-lg border px-3 text-champagne">Records</Link>} />;
  if (jar.get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>Collector cards are hidden in Demo.</p></div>;
  const [records, medals] = await Promise.all([getRecords(), shownMilestones()]);
  const cards: CollectorCard[] = [
    ...records.map((record, i) => ({
      id: `record-${record.label}`, title: record.label, headline: record.value, detail: record.sub, day: record.day, art: i % 12 + 1,
      href: record.id == null ? undefined : `/drives/${record.id}`,
    })),
    ...medals.map((medal, i) => ({
      id: `medal-${medal.key}`, title: medal.label, headline: "Milestone earned", detail: medal.detail ?? "", day: localDay(medal.shown_at),
      art: i % 12 + 1, href: "/money/milestones",
    })),
  ];
  return <div className="grid gap-4">{header}<DiscreetPanel><CardBinder cards={cards} /></DiscreetPanel></div>;
}
