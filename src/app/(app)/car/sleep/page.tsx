import type { Metadata } from "next";

import { Moon } from "lucide-react";

import { EmptyState, InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { PageHeader } from "@/components/page-header";
import { getSleepDays, type Segment } from "@/server/car-history";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sleep and wake" };

const COLOR: Record<Segment["kind"], string> = {
  asleep: "var(--info)",
  online: "var(--good)",
  offline: "var(--text-3)",
  driving: "var(--accent)",
  charging: "var(--warn)",
};
const NAME: Record<Segment["kind"], string> = { asleep: "Asleep", online: "Awake and parked", offline: "Out of reach", driving: "Driving", charging: "Charging" };
// Draw the background states first, then driving and charging on top of them.
const ORDER: Segment["kind"][] = ["offline", "online", "asleep", "charging", "driving"];

const dayText = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

export default async function SleepPage() {
  const days = await getSleepDays(14);
  const anyAsleep = days.some((d) => d.segments.some((s) => s.kind === "asleep"));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Sleep and wake"
        info={
          <InfoButton title="Sleep and wake">
            <p>
              One strip for each of the last 14 days, midnight to midnight in Demo region time. Colours show what TeslaMate recorded: asleep, awake and parked, out of reach (the car could not be contacted), driving and charging. Wake-ups count the times the car went from asleep to awake.
              Keeping the car asleep saves battery, so a day with many wake-ups costs a little more.
            </p>
          </InfoButton>
        }
      />
      {days.length === 0 ? (
        <EmptyState icon={Moon}>No states have been recorded for the last 14 days.</EmptyState>
      ) : (
        <Card title="Last 14 days" subtitle={anyAsleep ? undefined : "The car was never recorded as asleep in this period, so the asleep share is 0%."}>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 t-caption mb-3 text-text-2" aria-label="Legend">
            {(Object.keys(COLOR) as Segment["kind"][]).map((k) => (
              <li key={k} className="flex items-center gap-2">
                <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: COLOR[k] }} />
                {NAME[k]}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-3">
            {days.map((d) => (
              <div key={d.day}>
                <div className="t-footnote mb-1 flex justify-between gap-2 text-text-2">
                  <span className="font-medium text-foreground">{dayText(d.day)}</span>
                  <span>
                    {Math.round(d.asleepPct)}% asleep · {d.wakeups} {d.wakeups === 1 ? "wake-up" : "wake-ups"}
                  </span>
                </div>
                <svg viewBox="0 0 1440 24" preserveAspectRatio="none" className="block h-6 w-full rounded-[6px] bg-surface-2" role="img" aria-label={`${dayText(d.day)}: ${d.segments.length} periods, ${Math.round(d.asleepPct)}% asleep`}>
                  {ORDER.flatMap((kind) =>
                    d.segments
                      .filter((s) => s.kind === kind)
                      .map((s, i) => (
                        <rect key={`${kind}-${i}-${s.from}`} x={s.from} width={Math.max(2, s.to - s.from)} y={0} height={24} fill={COLOR[kind]} fillOpacity={kind === "offline" ? 0.35 : kind === "online" ? 0.55 : 0.9}>
                          <title>{`${NAME[kind]} ${hm(s.from)} to ${hm(s.to)}`}</title>
                        </rect>
                      )),
                  )}
                </svg>
              </div>
            ))}
            <div className="t-caption flex justify-between text-text-3" aria-hidden>
              <span>12 a.m.</span>
              <span>6 a.m.</span>
              <span>12 p.m.</span>
              <span>6 p.m.</span>
              <span>12 a.m.</span>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
