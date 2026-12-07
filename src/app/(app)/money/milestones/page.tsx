import type { Metadata } from "next";

import { Award, Sparkles } from "lucide-react";

import { EmptyState, InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { TZ } from "@/server/journal-data";
import { shownMilestones, upcomingMilestones } from "@/server/milestones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Medals" };

/** The medal cabinet: earned milestones struck in champagne with their date, the next ones as dim outlines with what is left. */
export default async function MilestonesPage() {
  const [rows, next] = await Promise.all([shownMilestones().catch(() => null), upcomingMilestones().catch(() => [])]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Medals"
        info={
          <InfoButton title="Medals">
            <p>A medal is struck at each of these: every 10,000 km, the first $1,000 saved against gas, each quarter of the loan paid, and 100 Uber shifts. A card shows once when you earn one. The dim outlines are the next ones, with what is left. Nothing here changes any figure; it reads the same numbers as the rest of the dashboard.</p>
          </InfoButton>
        }
      />
      {rows == null ? (
        <EmptyState>Could not read the medals just now. Try again in a moment.</EmptyState>
      ) : (
        <section aria-label="Medal drawer" className="rounded-[28px] border bg-[color-mix(in_srgb,var(--surface-1)_70%,black)] p-4 md:p-6">
          {rows.length === 0 && next.length === 0 && <EmptyState icon={Sparkles}>No medal yet.</EmptyState>}
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
            {rows.map((r) => (
              <li key={r.key} className="grid justify-items-center gap-2 text-center">
                <span aria-hidden className="grid size-20 place-items-center rounded-full border-2 border-champagne bg-[radial-gradient(circle_at_30%_25%,color-mix(in_srgb,var(--champagne)_55%,white),var(--champagne))] text-on-accent shadow-[inset_0_0_0_4px_rgb(0_0_0/0.12)]">
                  <Award className="size-9" strokeWidth={1.6} />
                </span>
                <span className="t-subhead font-medium">{r.label}</span>
                <span className="t-footnote text-text-2">{r.shown_at.toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: TZ })}</span>
              </li>
            ))}
            {next.map((r) => (
              <li key={r.key} className="grid justify-items-center gap-2 text-center opacity-70">
                <span aria-hidden className="grid size-20 place-items-center rounded-full border-2 border-dashed border-text-3 text-text-3">
                  <Award className="size-9" strokeWidth={1.2} />
                </span>
                <span className="t-subhead font-medium">{r.label}</span>
                <span className="t-footnote text-text-2">Not yet · {r.left}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
