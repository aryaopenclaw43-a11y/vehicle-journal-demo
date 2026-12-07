import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PlainDateField } from "@/components/kit/plain-date-field";
import { PageHeader } from "@/components/page-header";
import { offsetDay } from "@/lib/timeline";
import { runAudit } from "@/server/audit";
import { getDrives } from "@/server/drives";
import { getLedger } from "@/server/entries";
import { today } from "@/server/journal-data";
import { closedWeeks, reviewWeek } from "@/server/week-closures";

import { WeekReview } from "./review";

export const metadata: Metadata = { title: "Close the week" };

export default async function WeekReviewPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const [query, jar] = await Promise.all([searchParams, cookies()]);
  const header = <PageHeader title="Close the week" actions={<Link href="/money/entries" className="inline-flex min-h-11 items-center text-champagne underline">Ledger</Link>} />;
  if (jar.get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>Week review is hidden in Demo.</p></div>;
  const week = reviewWeek(query.day);
  const end = offsetDay(week, 6);
  const currentDay = today();
  const [drives, ledger, audit, closed] = await Promise.all([
    getDrives(week, end), getLedger(), runAudit().catch(() => null), closedWeeks().catch(() => null),
  ]);
  const untagged = drives.drives.filter(({ tag }) => !tag);
  const within = (day: string) => day >= week && day <= end;
  const gaps = ledger.gaps.filter(({ day }) => within(day));
  const duplicates = ledger.rows.filter((row) =>
    row.kind !== "tips" && row.start !== null && row.start <= end && (row.end ?? row.start) >= week && row.duplicates.length > 0);
  const findings = audit?.rows.filter(({ status }) => status === "check") ?? [];
  return <div className="mx-auto grid w-full max-w-3xl gap-4">{header}<DiscreetPanel>
    <form action="/money/week-review" className="flex flex-wrap items-end gap-2">
      <PlainDateField label="Day in the week" name="day" today={currentDay} defaultValue={end} className="min-h-11 w-full min-w-0 rounded-lg border bg-surface-2 px-2" />
      <button className="min-h-11 rounded-lg border px-3" type="submit">Review week</button>
    </form>
    <WeekReview key={week} week={week} end={end} closed={closed?.some((item) => item.week === week) ?? false} available={closed !== null}
      checks={[
        { title: "Untagged drives", lines: untagged.map((drive) => `${drive.km.toFixed(1)} km · drive ${drive.id}`), href: "/trips?show=untagged" },
        { title: "Expected entries", lines: gaps.map(({ day, label, count }) => `${day} · ${label} (${count})`), href: "/money/entries" },
        { title: "Possible duplicates", lines: duplicates.map(({ period, kind, duplicates }) => `${period} · ${kind} · ${duplicates.length} possible matches`), href: "/money/entries" },
        { title: "Trust and audit", lines: audit ? findings.map(({ label }) => label) : [], note: audit ? "Shows the latest audit window across the Journal." : "Audit is unavailable right now.", href: "/settings/trust" },
      ]} />
  </DiscreetPanel></div>;
}
