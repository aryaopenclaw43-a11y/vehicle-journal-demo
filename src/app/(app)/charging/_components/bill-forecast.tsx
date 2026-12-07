"use client";

import { InfoButton } from "@/components/kit";

import { Cash } from "../../money/_components/cash";

/** Next bill forecast: this month so far and where it will probably end. An estimate with a range. */
export function BillForecast({ f }: { f: { soFar: number; bill: number; low: number; high: number; daysLeft: number; basisDays: number; kwh: number } }) {
  return (
    <div className="mt-3 flex items-start gap-2 border-t border-separator pt-3">
      <p className="t-subhead flex-1">
        This month so far: <Cash v={f.soFar} />. At your usual pace it will end near <Cash v={f.bill} cents={false} /> (between <Cash v={f.low} cents={false} /> and <Cash v={f.high} cents={false} />). An estimate; the real bill replaces it when the month closes.
      </p>
      <InfoButton title="Next bill forecast" math={[
        { label: "Home kWh so far this month, plus expected", value: `${f.kwh.toFixed(0)} kWh` },
        { label: "Days left in the month", value: String(f.daysLeft) },
        { label: "Days of your own pattern used", value: String(f.basisDays) },
      ]}>
        <p>The days left are filled with your own average home charging for each weekday over the last {f.basisDays} days. The range uses your quieter and busier weekdays (the 25th and 75th percentile). It needs at least 28 days of history, and uses the current landlord rate.</p>
      </InfoButton>
    </div>
  );
}
