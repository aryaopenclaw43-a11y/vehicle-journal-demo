import type { Metadata } from "next";

import { CircleArrowUp } from "lucide-react";

import { EmptyState, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { getSoftwareHistory } from "@/server/car-history";
import { TZ } from "@/server/journal-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Software updates" };

export default async function SoftwarePage() {
  const steps = [...(await getSoftwareHistory())].reverse();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Software updates"
        info={
          <InfoButton title="Software updates">
            <p>
              Each version the car installed, and the median energy per km in the 30 days before and the 30 days after. Only drives of 3 km or more within 5 degrees of the same temperature are compared, so a colder month does not look like a worse update.
              Each side needs at least 5 drives.
            </p>
          </InfoButton>
        }
      />
      {steps.length === 0 ? (
        <EmptyState icon={CircleArrowUp}>TeslaMate has not recorded a software update yet.</EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          {steps.map((s) => {
            const diff = s.before.wh != null && s.after.wh != null && !s.note ? ((s.after.wh - s.before.wh) / s.before.wh) * 100 : null;
            return (
              <Card
                key={`${s.version}-${s.installed.toISOString()}`}
                title={`Version ${s.version}`}
                subtitle={`Installed ${s.installed.toLocaleDateString("en-CA", { day: "numeric", month: "long", year: "numeric", timeZone: TZ })}`}
                info={
                  <InfoButton
                    title={`Version ${s.version}`}
                    math={
                      s.note || diff == null
                        ? undefined
                        : [
                            { label: `Median Wh/km, 30 days before (${s.before.n} drives)`, value: `${Math.round(s.before.wh ?? 0)} Wh/km` },
                            { label: `Median Wh/km, 30 days after (${s.after.n} drives)`, value: `${Math.round(s.after.wh ?? 0)} Wh/km` },
                            { op: "=", label: "Change", value: `${diff > 0 ? "+" : ""}${diff.toFixed(1)}%` },
                          ]
                    }
                  >
                    <p>Drives within 5 degrees of the same temperature on both sides. A small change can be weather, traffic or tires rather than the update.</p>
                  </InfoButton>
                }
              >
                {s.note ? (
                  <p className="t-subhead text-text-2">
                    {s.note} Found {s.before.n} before and {s.after.n} after.
                  </p>
                ) : (
                  <p className="t-body">
                    About <strong className="figure">{Math.round(s.before.wh ?? 0)}</strong> Wh/km before and <strong className="figure">{Math.round(s.after.wh ?? 0)}</strong> Wh/km after
                    {diff != null ? `, ${Math.abs(diff) < 1 ? "no real change" : `${Math.abs(diff).toFixed(0)}% ${diff > 0 ? "more" : "less"} energy per km`}` : ""}.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
