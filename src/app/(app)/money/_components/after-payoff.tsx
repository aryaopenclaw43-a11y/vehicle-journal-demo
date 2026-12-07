"use client";

import { useState } from "react";

import { Card, InfoButton, Segmented } from "@/components/kit";
import { afterPayoff } from "@/lib/equity";

import { Cash } from "./cash";

/** After payoff: three simple what-ifs for the freed payment and the Uber share. Nothing is added to the plan. */
export function AfterPayoff({ endLabel, payment, uberShare }: { endLabel: string | null; payment: number; uberShare: number }) {
  const opts = afterPayoff(payment, uberShare);
  const [k, setK] = useState(opts[0].key);
  const cur = opts.find((o) => o.key === k) ?? opts[0];
  return (
    <Card
      title="After payoff"
      subtitle={endLabel ? `From ${endLabel}, when the plan finishes` : "When the plan finishes"}
      info={
        <InfoButton title="After payoff" math={[
          { label: "Bank payment freed up", value: `$${Math.round(payment).toLocaleString("en-CA")} a month` },
          { label: "Uber share that was being saved", value: `$${Math.round(uberShare).toLocaleString("en-CA")} a month` },
        ]}>
          <p>The planner&apos;s finish date is when the bank payment stops. Three ways to look at that money afterwards. Each shows a monthly figure and a five-year total (60 months, no interest). It uses the planner&apos;s own end date and settings, and adds nothing to the plan.</p>
        </InfoButton>
      }
    >
      <Segmented label="After payoff view" value={k} onChange={setK} options={opts.map((o) => ({ value: o.key, label: o.title }))} className="max-w-xl" />
      <p className="t-title-2 figure mt-4"><Cash v={cur.monthly} cents={false} /><span className="t-subhead text-text-2"> a month</span></p>
      <p className="t-subhead text-text-2"><Cash v={cur.five} cents={false} /> over five years</p>
      <p className="t-footnote mt-2 text-text-2">{cur.note}</p>
    </Card>
  );
}
