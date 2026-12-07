import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { getCareLog, washState } from "@/server/care";
import { today } from "@/server/journal-data";

import { CareView } from "./_view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Care" };

export default async function CarePage() {
  const [rows, wash] = await Promise.all([getCareLog(), washState().catch(() => null)]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Care"
        info={
          <InfoButton title="Care log">
            <p>A quick log of the small jobs: washes, interior cleans, wipers, washer fluid, the cabin filter and tire rotation, each with a date, an optional cost and a note. Tick the box to also record the cost as an expense in the Ledger.</p>
            <p>From November to April a reminder appears in Needs attention after 21 days of driving since the last wash, because of road salt. You can switch it off in Settings.</p>
          </InfoButton>
        }
      />
      <CareView rows={rows} today={today()} wash={wash} />
    </div>
  );
}
