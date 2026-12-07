import Link from "next/link";

import { Card } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { formatFigure } from "@/lib/figure-format";
import { currentFigures, figures } from "@/server/figures/registry";

type Section = { title: string; ids: readonly string[] };

const CAR: Section = { title: "Car", ids: ["car.odometer", "battery.level", "battery.range", "battery.health", "day.distance", "month.km"] };
const UBER: Section = { title: "Uber earnings", ids: ["day.earned", "earnings.week", "month.uber", "month.uberKm"] };
const MONEY: Section = {
  title: "Money",
  ids: ["money.paidPct", "money.paidOff", "money.loanBalance", "money.earnedBack", "money.realCost", "money.jar", "money.costPerKm", "month.gasSaved", "month.landlordBill"],
};
const CHARGING: Section = { title: "Charging", ids: ["day.energy", "month.landlordKwh", "charging.homeKwh", "charging.bill", "battery.level"] };

/** Which numbers each page's card shows. Every one is a dashboard figure, so it always matches the number shown elsewhere. */
export const KEY_NUMBER_SETS = {
  today: [CAR, UBER, MONEY],
  drives: [{ ...CAR, ids: ["car.odometer", "day.distance", "month.km", "month.uberKm", "battery.level"] }],
  battery: [{ ...CAR, ids: ["battery.level", "battery.range", "battery.health", "car.odometer"] }],
  charging: [CHARGING],
  earnings: [UBER, { title: "Money", ids: ["money.earnedBack", "money.jar", "month.gasSaved"] }],
  money: [UBER, MONEY],
} satisfies Record<string, Section[]>;

export type KeyNumbersSet = keyof typeof KEY_NUMBER_SETS;

/** One card holding the important numbers for the page it sits on. Each links to that figure's history. Hidden in Privacy and Demo. */
export async function KeyNumbers({ set, title = "Key numbers" }: { set: KeyNumbersSet; title?: string }) {
  const sections = KEY_NUMBER_SETS[set];
  const wanted = new Set(sections.flatMap((s) => s.ids));
  const chosen = figures.filter((f) => wanted.has(f.id));
  const values = new Map((await currentFigures(chosen)).map((f) => [f.id, f.value]));
  const label = new Map(chosen.map((f) => [f.id, f]));
  return (
    <Card title={title} subtitle="The same figures the rest of the Journal uses. Tap one for its history.">
      <DiscreetPanel>
        <div className="grid gap-5">
          {sections.map((s) => (
            <section key={s.title} aria-label={s.title}>
              <h3 className="t-subhead text-text-2 mb-2">{s.title}</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                {s.ids.flatMap((id) => {
                  const f = label.get(id);
                  if (!f) return [];
                  const value = (values.get(id) ?? null) as string | number | null;
                  return [
                    <div key={id} className="min-w-0">
                      <dt className="t-footnote text-text-2">{f.label}</dt>
                      <dd className="t-headline tabular-nums">
                        <Link href={`/figures?id=${id}`} className="hover:underline">{formatFigure(value, f.unit)}</Link>
                      </dd>
                    </div>,
                  ];
                })}
              </dl>
            </section>
          ))}
        </div>
      </DiscreetPanel>
    </Card>
  );
}
