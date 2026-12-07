import Link from "next/link";

import { Card } from "@/components/kit/card";
import { money } from "@/lib/format";
import { getFuture } from "@/server/money-instruments";

export type Look = "dials" | "scales" | "dots";
export const lookFrom = (v: string | undefined): Look => (v === "scales" || v === "dots" ? v : "dials");
const LOOKS: [Look, string][] = [
  ["dials", "Dials"],
  ["scales", "Scales"],
  ["dots", "Field of dots"],
];

/** "Look" switch (work order 8, items 55 and 56). Dials stay the default; the other two show the same figures differently. */
export function LookSwitch({ look }: { look: Look }) {
  return (
    <nav aria-label="Money look" className="flex flex-wrap items-center gap-2">
      <span className="t-footnote text-text-2">Look</span>
      {LOOKS.map(([key, label]) => (
        <Link
          key={key}
          href={key === "dials" ? "/money" : `/money?look=${key}`}
          aria-current={key === look ? "page" : undefined}
          scroll={false}
          className={`inline-flex min-h-11 items-center rounded-xl border px-3 ${key === look ? "border-champagne text-champagne" : "text-text-2"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** The Scales or the Field of dots, from the same planner figures the Money dials use. */
export async function MoneyLook({ look }: { look: "scales" | "dots" }) {
  const plan = await getFuture().catch(() => null);
  if (!plan)
    return (
      <Card title={look === "scales" ? "The Scales" : "Field of dots"}>
        <p>The figures could not be read just now.</p>
      </Card>
    );
  if (look === "scales") {
    const cost = [plan.scales.payment, plan.scales.insurance, plan.scales.electricity].reduce<number>(
      (a, b) => a + (b ?? 0),
      0,
    );
    const back = [plan.scales.uber, plan.scales.saved].reduce<number>((a, b) => a + (b ?? 0), 0);
    const tilt = Math.max(-1, Math.min(1, (cost - back) / Math.max(1, cost + back))) * 6;
    return (
      <Card title="The Scales" subtitle="This month's costs against what the car earns back">
        <figure className="relative mx-auto mb-3 max-w-lg overflow-hidden rounded-2xl bg-black">
          {/* biome-ignore lint/performance/noImgElement: a small local illustration */}
          <img
            src="/views/money/scales/brass-balance-960.webp"
            alt="Brass balance scales (an illustration; the figures on the pans are your real ones)"
            className="block w-full"
            loading="lazy"
          />
          <figcaption
            className="pointer-events-none absolute inset-x-0 bottom-[14%] flex justify-between px-[12%] text-center text-sm font-semibold text-white"
            data-private
          >
            <span
              className="w-[34%] rounded-lg bg-black/60 px-2 py-1"
              style={{ transform: `translateY(${tilt}px)`, transition: "transform 1.5s ease" }}
            >
              Costs
              <br />
              {money(cost, true)}
            </span>
            <span
              className="w-[34%] rounded-lg bg-black/60 px-2 py-1"
              style={{ transform: `translateY(${-tilt}px)`, transition: "transform 1.5s ease" }}
            >
              Earned back
              <br />
              {money(back, true)}
            </span>
          </figcaption>
        </figure>
        <ul className="grid gap-1 text-sm" data-private>
          <li>
            Monthly payment {money(plan.scales.payment ?? 0, true)} · Insurance{" "}
            {money(plan.scales.insurance ?? 0, true)} · Estimated electricity{" "}
            {money(plan.scales.electricity ?? 0, true)}
          </li>
          <li>
            Uber payoff share {money(plan.scales.uber ?? 0, true)} · Estimated gas saved{" "}
            {money(plan.scales.saved ?? 0, true)}
          </li>
        </ul>
        <p className="t-footnote text-text-2">
          The pans sit a little lower on the heavier side. Same figures as the dials.
        </p>
      </Card>
    );
  }
  const paid = Math.max(0, plan.principal - plan.currentBalance);
  const full = Math.ceil(plan.principal / 10);
  const count = Math.min(20_000, full);
  const paidCount =
    full > 20_000 ? Math.floor((paid / plan.principal) * count) : Math.min(count, Math.floor(paid / 10));
  const height = Math.max(1, Math.ceil(count / 100));
  // Each instalment already paid covers the dots its principal paid off, in order. Hovering or focusing a block names the payment and its principal.
  const unit = full > 20_000 ? plan.principal / count : 10;
  let cursor = 0;
  const blocks = plan.instalments.flatMap((step) => {
    const from = Math.min(paidCount, Math.floor(cursor / unit));
    cursor += step.principal;
    const to = Math.min(paidCount, Math.floor(cursor / unit));
    const rects: { x: number; y: number; w: number }[] = [];
    for (let n = from; n < to; ) {
      const row = Math.floor(n / 100);
      const end = Math.min(to, (row + 1) * 100);
      rects.push({ x: n % 100, y: row, w: end - n });
      n = end;
    }
    return rects.length
      ? [{ date: step.date, label: `${step.date}: ${money(step.principal, true)} of principal`, rects }]
      : [];
  });
  const fill = (n: number, ink: string) => (
    <>
      <rect width="100" height={Math.floor(n / 100)} fill={ink} />
      <rect width={n % 100} y={Math.floor(n / 100)} height="1" fill={ink} />
    </>
  );
  return (
    <Card
      title="Field of dots"
      subtitle={full <= 20_000 ? "Each dot is $10 of the original loan" : "The field is scaled for this loan"}
    >
      <p data-private>
        {money(paid, true)} principal paid · {money(plan.currentBalance, true)} outstanding
      </p>
      <svg
        viewBox={`0 0 100 ${height}`}
        className="w-full"
        role="img"
        aria-label="Paid principal in gold and remaining principal in grey"
      >
        <defs>
          <pattern id="look-dot-paid" width="1" height="1" patternUnits="userSpaceOnUse">
            <circle cx=".5" cy=".5" r=".33" fill="var(--champagne)" />
          </pattern>
          <pattern id="look-dot-open" width="1" height="1" patternUnits="userSpaceOnUse">
            <circle cx=".5" cy=".5" r=".33" fill="var(--text-3)" />
          </pattern>
        </defs>
        {fill(count, "url(#look-dot-open)")}
        {fill(paidCount, "url(#look-dot-paid)")}
        {blocks.map((b) => (
          <g key={b.date} tabIndex={0} aria-label={b.label} className="look-dot-block">
            <title>{b.label}</title>
            {b.rects.map((r) => (
              <rect key={`${r.x}:${r.y}`} x={r.x} y={r.y} width={r.w} height="1" fill="transparent" />
            ))}
          </g>
        ))}
      </svg>
      <p className="t-footnote text-text-2">
        Rows run left to right in the order principal was paid. Hover or focus a stretch of gold dots to see which
        payment paid it off. The plan records no lump sums, so none are drawn.
      </p>
    </Card>
  );
}
