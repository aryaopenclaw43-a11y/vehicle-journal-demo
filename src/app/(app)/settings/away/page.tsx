import type { Metadata } from "next";
import { cookies } from "next/headers";

import { Card } from "@/components/kit";
import { awaySet } from "@/lib/away-mode";
import { awayRanges } from "@/server/away";

import { AddAwayForm, RemoveAway } from "./forms";

export const metadata: Metadata = { title: "Away mode" };
export const dynamic = "force-dynamic";

const show = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function AwayPage() {
  if ((await cookies()).get("demo")?.value === "1") {
    return <div className="grid gap-4"><h1 className="t-large-title">Away mode</h1><Card>Away mode is hidden in Demo.</Card></div>;
  }
  const ranges = await awayRanges().catch(() => []);
  const total = awaySet(ranges).size;
  return (
    <div className="grid gap-4">
      <h1 className="t-large-title">Away mode</h1>
      <p className="t-subhead text-text-2">Mark dates when you were away, such as a holiday, or when the car was at the body shop. Away days are dotted on the year ring, and the Home charging streak, the usual first drive, the usual evening and the weekly-goal streak leave them out, saying so in their “i”. Totals, costs and every other figure stay exactly as they were.</p>
      <Card title="Away dates" subtitle={total ? `${total} ${total === 1 ? "day" : "days"} marked` : undefined}>
        {ranges.length === 0 ? <p className="t-subhead text-text-2">No away dates yet.</p> : (
          <ul className="grid gap-3" data-private>
            {ranges.map((r) => {
              const label = r.from === r.to ? show(r.from) : `${show(r.from)} to ${show(r.to)}`;
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0"><p className="t-body">{label}</p>{r.note && <p className="t-footnote text-text-2">{r.note}</p>}</div>
                  <RemoveAway id={r.id} label={label} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card title="Mark dates as away"><AddAwayForm /></Card>
    </div>
  );
}
