import type { Metadata } from "next";

import { Wrench } from "lucide-react";

import { EmptyState, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { List, Row } from "@/components/kit/list";
import { PageHeader } from "@/components/page-header";
import { getServiceTimeline } from "@/server/car-history";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Service timeline" };

const kmText = (n: number) => `${Math.round(n).toLocaleString("en-CA")} km`;
const dateText = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function ServiceTimelinePage() {
  const t = await getServiceTimeline();
  const odo = t.odometer ?? 0;
  const max = Math.max(odo + 15_000, ...t.items.map((i) => i.km + 2_000));
  const min = Math.max(0, Math.floor(Math.min(odo, ...t.items.map((i) => i.km)) / 5_000) * 5_000 - 2_000);
  const nextByDistance = t.items.find((item) => item.kind === "due");
  const nextByDate = [...t.monthsOnly].sort((a, b) => a.due.localeCompare(b.due))[0];
  const W = 1000;
  const x = (km: number) => 40 + ((km - min) / Math.max(1, max - min)) * (W - 80);
  const ticks: number[] = [];
  for (let k = Math.ceil(min / 10_000) * 10_000; k <= max; k += 10_000) ticks.push(k);
  // Stagger the labels on three rows so neighbours do not collide.
  const row = (i: number) => 30 + (i % 3) * 22;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Service timeline"
        sub={t.odometer != null ? `The car is at ${kmText(odo)}` : undefined}
        info={
          <InfoButton title="Service timeline">
            <p>One line by odometer. Circles are service you marked done, with the date. Diamonds are when the next one is due by distance, counted from the last time it was done. Items due by time only are listed under the line.</p>
          </InfoButton>
        }
      />
      {(nextByDistance || nextByDate) && <Card title="Next service">
        <dl className="grid gap-3 sm:grid-cols-2">
          {nextByDistance && <div><dt className="text-sm text-text-2">By distance</dt><dd>{nextByDistance.label} · {kmText(nextByDistance.km)}</dd></div>}
          {nextByDate && <div><dt className="text-sm text-text-2">By date</dt><dd>{nextByDate.label} · {dateText(nextByDate.due)}</dd></div>}
        </dl>
      </Card>}
      <Card title="By kilometres">
        {t.items.length === 0 ? (
          <EmptyState icon={Wrench}>No service recorded yet. Mark an item done from Home, Next service due, and it appears here.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} 190`} className="block h-auto w-full min-w-[640px]" role="img" aria-label="Service done and due, by kilometres on the odometer">
              <line x1={40} x2={W - 40} y1={110} y2={110} stroke="var(--separator-strong)" strokeWidth={2} />
              {ticks.map((k) => (
                <g key={k}>
                  <line x1={x(k)} x2={x(k)} y1={104} y2={116} stroke="var(--separator-strong)" />
                  <text x={x(k)} y={134} textAnchor="middle" fontSize="12" fill="var(--text-3)">
                    {`${k / 1000}k`}
                  </text>
                </g>
              ))}
              {t.odometer != null && (
                <g>
                  <line x1={x(odo)} x2={x(odo)} y1={20} y2={176} stroke="var(--accent)" strokeWidth={2} strokeDasharray="4 4" />
                  <text x={x(odo)} y={14} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--accent)">
                    Now
                  </text>
                </g>
              )}
              {t.items.map((i, n) => {
                const cx = x(i.km);
                return (
                  <g key={`${i.kind}-${i.id}-${i.km}`}>
                    <line x1={cx} x2={cx} y1={row(n) + 6} y2={110} stroke="var(--separator-strong)" />
                    {i.kind === "done" ? (
                      <circle cx={cx} cy={110} r={7} fill="var(--good)" stroke="var(--surface-1)" strokeWidth={2} />
                    ) : (
                      <rect x={cx - 6} y={104} width={12} height={12} transform={`rotate(45 ${cx} 110)`} fill={odo >= i.km ? "var(--warn)" : "var(--info)"} stroke="var(--surface-1)" strokeWidth={2} />
                    )}
                    <text x={cx} y={row(n)} textAnchor="middle" fontSize="12" fontWeight="500" fill="var(--text)">
                      {i.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
        <p className="t-footnote mt-2 text-text-2">Circle: done. Diamond: due next (amber once passed).</p>
      </Card>
      {t.items.length > 0 && (
        <List heading="In order">
          {t.items.map((i) => (
            <Row
              key={`l-${i.kind}-${i.id}-${i.km}`}
              label={`${i.label}, ${i.kind === "done" ? "done" : "due"}`}
              sub={i.kind === "done" ? (i.date ? dateText(i.date) : undefined) : odo >= i.km ? `${kmText(odo - i.km)} over` : `${kmText(i.km - odo)} to go`}
              value={kmText(i.km)}
            />
          ))}
        </List>
      )}
      {t.monthsOnly.length > 0 && (
        <List heading="Due by date only">
          {t.monthsOnly.map((m) => (
            <Row key={m.label} label={m.label} value={dateText(m.due)} />
          ))}
        </List>
      )}
    </div>
  );
}
