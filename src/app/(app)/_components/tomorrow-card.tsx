import { BatteryCharging, CheckCircle2, Snowflake } from "lucide-react";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import type { TomorrowPlan } from "@/server/car-plan";

/** One row of a split-flap board: each character sits on its own small tile with a hairline across the middle. */
function Flap({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="t-footnote text-text-2">{label}</span>
      <span className="sr-only">{text}</span>
      <span className="flex gap-[3px]" aria-hidden="true">
        {[...text].map((ch, i) => (
          <span key={i} className="flap relative grid h-8 w-[1.1rem] place-items-center rounded-[5px] bg-surface-3 text-[1.05rem] font-semibold tabular-nums">
            {ch === " " ? " " : ch}
          </span>
        ))}
      </span>
    </div>
  );
}

/**
 * C1 and C2, restyled in G3 (9) as a quiet departure board: the usual first drive, tomorrow's low and the expected range on
 * three flap rows, and the plug verdict as the large line. Every figure is the plan's own; the "i" is unchanged.
 */
export function TomorrowCard({ plan }: { plan: TomorrowPlan }) {
  const Icon = plan.verdict === "plug" ? BatteryCharging : CheckCircle2;
  const w = plan.winter;
  const deg = (n: number) => `${Math.round(n)}°C`.replace("-", "−");
  return (
    <Card
      title={`Tomorrow, ${plan.weekday}`}
      info={
        <InfoButton title="What tomorrow needs" math={plan.math}>
          <p>
            The km are your own usual driving on that weekday (the median of the last 8, apart from Uber) plus the Uber km you usually drive that day. The energy per km comes from your own temperature curve on the Winter page, at tomorrow's forecast.
            This is advice only. The dashboard never controls the car.
          </p>
        </InfoButton>
      }
    >
      {w && (
        <div className="mb-3 grid gap-2 rounded-[14px] border bg-surface-2/60 p-3">
          {w.firstDrive && <Flap label="First drive" text={w.firstDrive} />}
          <Flap label="Forecast low" text={deg(w.low)} />
          {w.rangeKm != null && <Flap label="Expected range" text={`${Math.round(w.rangeKm)} km`} />}
        </div>
      )}
      <p className="t-title-2 flex items-start gap-2">
        <Icon aria-hidden className={plan.verdict === "plug" ? "mt-1 size-5 shrink-0 text-warn" : "mt-1 size-5 shrink-0 text-good"} strokeWidth={1.75} />
        {plan.line}
      </p>
      {w && (
        <p className="t-subhead mt-3 flex items-start gap-2 text-text-2">
          <Snowflake aria-hidden className="mt-0.5 size-[18px] shrink-0 text-info" strokeWidth={1.75} />
          {w.text}
        </p>
      )}
    </Card>
  );
}
