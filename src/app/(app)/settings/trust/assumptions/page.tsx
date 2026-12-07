import type { Metadata } from "next";
import Link from "next/link";

import { Card } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { figureById } from "@/server/figures/registry";
import { type Assumption, getAssumptions } from "@/server/figures/assumptions";

export const metadata: Metadata = { title: "Assumptions" };
export const dynamic = "force-dynamic";

const amount = (n: number, unit: string) => {
  const sign = n < 0 ? "−" : "+";
  const v = Math.abs(n);
  return unit === "CAD" ? `${sign}$${v.toFixed(2)}` : `${sign}${v.toFixed(1)}${unit === "%" ? " points" : ` ${unit}`}`;
};

function Matters({ a }: { a: Assumption }) {
  if (!a.effects) return <p className="t-subhead text-text-2">Not worked out yet. The effect of a 10% change here has not been measured, so no number is shown.</p>;
  if (!a.effects.length) return <p className="t-subhead text-text-2">There is no reading to compare right now, so no number is shown.</p>;
  return (
    <ul className="grid gap-1">
      {a.effects.map((e) => {
        const [lo, hi] = [e.low, e.high].sort((x, y) => x - y);
        return (
          <li key={e.figureId} className="t-subhead text-text-2">
            {e.label}: <span className="figure text-foreground">{amount(lo, e.unit)}</span> to <span className="figure text-foreground">{amount(hi, e.unit)}</span> if this moved by 10%
          </li>
        );
      })}
    </ul>
  );
}

export default async function AssumptionsPage() {
  const rows = await getAssumptions();
  return (
    <div className="grid gap-4">
      <Link href="/settings/trust" className="press t-body inline-flex min-h-11 items-center text-champagne">Trust and audit</Link>
      <h1 className="t-large-title">Assumptions</h1>
      <p className="t-subhead text-text-2">Every number the Journal has to guess or take from a setting. Each shows its value, where to change it, the figures it touches and how much a 10% move would change them. Where the effect has not been worked out, it says so.</p>
      <DiscreetPanel>
      <ul className="grid gap-3">
        {rows.map((a) => (
          <li key={a.id}>
            <Card title={a.label} subtitle={`${a.value} · ${a.origin}`}>
              <div className="grid gap-3">
                <p className="t-subhead"><Link href={a.href} className="text-champagne underline">{a.where}</Link></p>
                <p className="t-subhead text-text-2">
                  Touches: {a.figures.length ? a.figures.map((id) => figureById(id)?.label ?? id).join(", ") : "figures that are not in the registry yet (see the page it is used on)"}.
                </p>
                <div>
                  <h2 className="t-footnote text-text-2">How much it matters</h2>
                  <Matters a={a} />
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      </DiscreetPanel>
    </div>
  );
}
