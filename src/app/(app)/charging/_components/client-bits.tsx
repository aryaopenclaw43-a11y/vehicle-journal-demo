"use client";

import { useRouter } from "next/navigation";

import { InfoButton, Segmented } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { useLive } from "@/components/live/live-provider";
import { num } from "@/lib/car";

export function CostTabs({ value }: { value: string }) {
  const router = useRouter();
  return (
    <Segmented
      label="Period"
      value={value}
      onChange={(v) => router.push(`/charging?cr=${v}`, { scroll: false })}
      options={[
        { value: "1m", label: "Month" },
        { value: "3m", label: "3 months" },
        { value: "year", label: "Year" },
        { value: "all", label: "All" },
      ]}
    />
  );
}

/** Item 69: while the car charges, how long until it reaches the charge limit. Appears only then. */
export function TimeToFull() {
  const { snap } = useLive();
  const v = (k: string) => snap?.values[k]?.value;
  if (v("state") !== "charging") return null;
  const h = num(v("time_to_full_charge"));
  const limit = num(v("charge_limit_soc"));
  const bat = num(v("battery_level"));
  const kw = num(v("charger_power"));
  const mins = h == null ? null : Math.round(h * 60);
  return (
    <Card
      title="Charging now"
      info={
        <InfoButton title="Time to full">
          <p>The car's own estimate of the time left to reach the charge limit, from TeslaMate's live feed. It changes as the charging speed changes.</p>
        </InfoButton>
      }
    >
      <p className="t-title-1 figure">{mins == null ? "Working it out" : mins < 1 ? "Almost there" : mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`}</p>
      <p className="t-footnote text-text-2">
        {bat != null ? `${bat}% now` : ""}
        {limit != null ? `, up to ${limit}%` : ""}
        {kw ? ` · ${kw} kW` : ""}
      </p>
    </Card>
  );
}
