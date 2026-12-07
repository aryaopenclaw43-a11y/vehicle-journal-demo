"use client";

import { useMemo, useState } from "react";

import { InfoButton, KSlider } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { longDate, money } from "@/lib/format";
import { simulate } from "@/lib/planner";

type Base = { balance: number; ratePct: number; payment: number; nextDate: string };

const span = (m: number) => {
  const n = Math.abs(m);
  const y = Math.floor(n / 12);
  const r = n % 12;
  return [y ? `${y} ${y === 1 ? "year" : "years"}` : "", r ? `${r} ${r === 1 ? "month" : "months"}` : ""].filter(Boolean).join(" ") || "no time";
};
const monthsBetween = (a: string | null, b: string | null) => {
  if (!a || !b) return 0;
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
};

const simulateExtra = (base: Base, extra: number) => simulate({
  ...base, payment: base.payment + extra, savePct: 0, lumpSum: 0, gasMonthly: 0, uberMonthly: 0,
});

/** Item 52: a slider for an extra monthly payment. The payoff date and the interest saved move as it moves. */
export function ExtraPayment({ base }: { base: Base }) {
  const [extra, setExtra] = useState(0);
  const plain = useMemo(() => simulateExtra(base, 0), [base]);
  const withExtra = useMemo(() => simulateExtra(base, extra), [base, extra]);
  const sooner = monthsBetween(withExtra.endDate, plain.endDate);
  const saved = plain.interest - withExtra.interest;
  return (
    <Card
      title="Pay a little extra each month"
      subtitle="On top of the bank's regular payment"
      info={
        <InfoButton
          title="Extra payment"
          math={[
            { label: "Regular payment", value: money(base.payment, false) },
            { op: "+", label: "Extra each month", value: money(extra, false) },
            { op: "=", label: "Paid each month", value: money(base.payment + extra, false) },
            { label: "Paid off", value: longDate(withExtra.endDate), note: `instead of ${longDate(plain.endDate)}` },
            { label: "Interest saved", value: money(Math.max(0, saved), false) },
          ]}
        >
          <p>This looks only at extra money every month from now on, with none of the side-account plan. Ask your bank that extra payments go straight to the principal with no fee.</p>
        </InfoButton>
      }
    >
      <p className="t-title-1 figure">
        {money(extra, false)}
        <span className="unit ml-1">extra a month</span>
      </p>
      <KSlider label="Extra payment each month" value={extra} onChange={setExtra} min={0} max={1000} step={25} presets={[0, 100, 250, 500].map((v) => ({ label: v === 0 ? "None" : `$${v}`, value: v }))} />
      <p className="t-body mt-3" aria-live="polite">
        {extra === 0 ? `Paid off ${longDate(plain.endDate)} with the regular payment.` : `Paid off ${longDate(withExtra.endDate)}, ${span(sooner)} sooner, and ${money(Math.max(0, saved), false)} less interest.`}
      </p>
    </Card>
  );
}
