import { CloudSun } from "lucide-react";
import { Check } from "@/components/check";
import { boardTodayIds } from "@/lib/figure-ids";

import { InfoButton } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { IconTile } from "@/components/kit/list";
import { km, money } from "@/lib/format";
import type { TodayNumbers, WeatherStrip } from "@/server/home";

/** "12% above your 30-day average", or a plain note when there is nothing to compare with yet. */
function against(value: number, avg: number, unitless = false) {
  if (avg < (unitless ? 0.05 : 0.5)) return "no 30-day average yet";
  if (value <= 0) return `nothing yet today (usually ${unitless ? avg.toFixed(1) : Math.round(avg).toLocaleString("en-CA")})`;
  const pct = Math.round((value / avg - 1) * 100);
  if (Math.abs(pct) < 3) return "about your 30-day average";
  return `${Math.abs(pct)}% ${pct > 0 ? "above" : "below"} your 30-day average`;
}

/** Item 16: km driven, money earned and kWh used today, each against the average day of the last 30. */
export function TodayCard({ t }: { t: TodayNumbers }) {
  const cells = [
    { label: "Driven", value: km(t.km), unit: "km", note: against(t.km, t.avg.km), avg: `${km(t.avg.km)} km` },
    { label: "Earned", value: money(t.earned, false), note: against(t.earned, t.avg.earned), avg: money(t.avg.earned, false) },
    { label: "Energy used", value: t.kwh < 10 ? t.kwh.toFixed(1) : km(t.kwh), unit: "kWh", note: against(t.kwh, t.avg.kwh, true), avg: `${t.avg.kwh.toFixed(1)} kWh` },
  ];
  return (
    <Card
      title="Today"
      info={
        <InfoButton
          title="Today"
          figureIds={boardTodayIds}
          math={[
            { label: "Average day: km", value: `${km(t.avg.km)} km` },
            { label: "Average day: earned", value: money(t.avg.earned, true) },
            { label: "Average day: energy", value: `${t.avg.kwh.toFixed(1)} kWh` },
          ]}
        >
          <p>Today so far, against the average day over the 30 days before today.</p>
          <p>Earnings entered for several days are spread evenly over those days. Energy is what the car took from the charger today.</p>
        </InfoButton>
      }
    >
      <Check name="day.distance" value={t.km} />
      <Check name="day.energy" value={t.kwh} />
      <Check name="day.earned" value={t.earned} />
      <dl className="grid grid-cols-3 gap-3">
        {cells.map((c) => (
          <div key={c.label} className="min-w-0">
            <dt className="t-subhead text-text-2">{c.label}</dt>
            <dd className="t-title-1 figure truncate">
              {c.value}
              {c.unit && <span className="unit ml-1">{c.unit}</span>}
            </dd>
            <dd className="t-footnote text-text-2">{c.note}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/** Item 20: a short paragraph built on the server. Before noon it is open; after noon it is one line. */
export function BriefCard({ full, short, morning }: { full: string; short: string; morning: boolean }) {
  return (
    <Card
      title={morning ? "Morning brief" : "Brief"}
      info={
        <InfoButton title="Morning brief">
          <p>Plain sentences put together from the battery, today's weather and what needs attention. No AI is used. It collapses to one line after noon.</p>
        </InfoButton>
      }
    >
      <p className={morning ? "t-body" : "t-subhead text-text-2"}>{morning ? full : short}</p>
    </Card>
  );
}

const d = (n: number) => `${Math.round(n)}`.replace("-", "−");

/** Item 21: today's high, low and conditions, with the expected effect on range from the owner's own data. */
export function WeatherCard({ w }: { w: NonNullable<WeatherStrip> }) {
  return (
    <Card
      title="Weather"
      info={
        <InfoButton title="Weather and range" changeHref="/winter" changeLabel="Open Winter">
          <p>Today's forecast for Demo region from Open-Meteo. The range effect compares your real range at today's temperature with your best range, from your own drives on the Winter page.</p>
        </InfoButton>
      }
    >
      <div className="flex items-center gap-3">
        <IconTile icon={CloudSun} tone="info" />
        <div className="min-w-0">
          <p className="t-headline">
            {d(w.high)}° / {d(w.low)}°{w.conditions ? ` · ${w.conditions}` : ""}
          </p>
          {w.effect && <p className="t-footnote text-text-2">{w.effect}</p>}
        </div>
      </div>
    </Card>
  );
}
