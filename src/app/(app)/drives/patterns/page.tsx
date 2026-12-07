import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { figure } from "@/server/prepared";

import { PatternGrid } from "./_grid";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Weekly pattern" };

export default async function PatternsPage() {
  const p = await figure("weekly-pattern");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Weekly pattern"
        info={
          <InfoButton title="Weekly pattern">
            <p>When you drive most: a grid of weekdays by hour, from the start time of each drive in Demo region time. Darker squares mean more drives, or more km. Switch between the two.</p>
          </InfoButton>
        }
      />
      <PatternGrid count={p.count} km={p.km} drives={p.drives} />
    </div>
  );
}
