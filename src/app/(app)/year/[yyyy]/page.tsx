import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Card } from "@/components/kit/card";
import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { km, money } from "@/lib/format";
import { getYearReview } from "@/server/money-extra";

import { Reveal } from "./_reveal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Year in review" };

export default async function YearPage({ params }: { params: Promise<{ yyyy: string }> }) {
  const y = Number((await params).yyyy);
  if (!Number.isInteger(y) || y < 2020 || y > 2100) notFound();
  const r = await getYearReview(y);
  const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", timeZone: "UTC" });
  const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const big = (label: string, value: string, note?: string) => (
    <Reveal>
      <Card>
        <p className="t-subhead text-text-2">{label}</p>
        <p className="t-display figure">{value}</p>
        {note && <p className="t-footnote text-text-2">{note}</p>}
      </Card>
    </Reveal>
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${y} in review`}
        info={
          <InfoButton title="Year in review">
            <p>The year's totals and records, from TeslaMate's drives and charges and from your own entries. Sections appear as you scroll. With reduced motion switched on they simply show.</p>
          </InfoButton>
        }
      />
      {big("You drove", `${km(r.km)} km`, `${r.drives} drives`)}
      {r.bestMonth && big("Busiest month", monthName(r.bestMonth[0]), `${km(r.bestMonth[1])} km`)}
      {r.busiestDay && big("Longest day", `${r.busiestDay[1].toFixed(0)} km`, dayName(r.busiestDay[0]))}
      {r.longest && (
        <Reveal>
          <Card title="Longest drive" href={`/drives/${r.longest.id}`}>
            <p className="t-display figure">{r.longest.km.toFixed(1)} km</p>
            <p className="t-footnote text-text-2">to {(r.longest.to ?? "an unknown place").split(",")[0]}</p>
          </Card>
        </Reveal>
      )}
      {r.efficient && (
        <Reveal>
          <Card title="Most efficient drive" href={`/drives/${r.efficient.id}`}>
            <p className="t-display figure">{Math.round(r.efficient.whKm)} Wh/km</p>
          </Card>
        </Reveal>
      )}
      {big("Charged", `${r.kwh < 10 ? r.kwh.toFixed(1) : km(r.kwh)} kWh`, `${r.charges} charging sessions`)}
      {big("Uber earnings", money(r.earned, false), "with tips")}
      {big("Expenses", money(r.expenses, false))}
      <p className="t-footnote text-text-3">
        <Link href="/money/insights" className="text-champagne">
          Back to money insights
        </Link>
      </p>
    </div>
  );
}
