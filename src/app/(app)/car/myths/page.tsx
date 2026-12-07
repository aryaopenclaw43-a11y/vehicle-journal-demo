import Link from "next/link";

import type { Metadata } from "next";

import { PageHeader } from "@/components/page-header";
import { getPhantomDrain } from "@/server/charging-extra";
import { getAllDrives } from "@/server/drive-data";
import { chargeCost, getCharges, getCostBook, getPrices } from "@/server/journal-data";

export const metadata: Metadata = { title: "Myth lab" };
export const dynamic = "force-dynamic";

type Myth = {
  claim: string;
  verdict: "Holds in your data" | "Does not hold in your data" | "Not enough data";
  evidence: string;
  href?: string;
  label?: string;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const wh = (n: number | null) => (n == null ? "n/a" : `${Math.round(n)} Wh/km`);

/**
 * Myth lab (work order 8, item 95, first version): a few common claims about electric cars, each checked only against this car's own recorded drives, charges and parked
 * stretches. Every line says how many records it used and what the groups were; a group needs at least five records or the claim says "Not enough data". "Holds in
 * your data" is not a general truth: it only describes these records. Eight claims so far; not built: preheating, fast charging past 80% and Sentry, which need data the Journal does not keep, and the experiment runner (94).
 */
export default async function MythsPage() {
  const [drives, charges, drain, prices, book] = await Promise.all([
    getAllDrives().catch(() => []),
    getCharges().catch(() => []),
    getPhantomDrain().catch(() => null),
    getPrices().catch(() => null),
    getCostBook().catch(() => undefined),
  ]);
  const eff = drives.filter((d) => d.whKm != null && d.km >= 1);
  const MIN = 5;
  const myths: Myth[] = [];

  // 1. Cold weather costs energy.
  const cold = eff.filter((d) => d.temp != null && d.temp < 0 && d.km >= 3).map((d) => d.whKm as number);
  const mild = eff
    .filter((d) => d.temp != null && d.temp >= 12 && d.temp <= 26 && d.km >= 3)
    .map((d) => d.whKm as number);
  if (cold.length >= MIN && mild.length >= MIN) {
    const c = avg(cold) as number;
    const m = avg(mild) as number;
    myths.push({
      claim: "Cold weather uses noticeably more energy per kilometre.",
      verdict: c > m * 1.05 ? "Holds in your data" : "Does not hold in your data",
      evidence: `Drives of 3 km or more below 0 °C averaged ${wh(c)} (${cold.length} drives); drives between 12 and 26 °C averaged ${wh(m)} (${mild.length} drives): ${Math.round(((c - m) / m) * 100)}% ${c >= m ? "more" : "less"} in the cold.`,
      href: "/winter",
      label: "Winter and range",
    });
  } else
    myths.push({
      claim: "Cold weather uses noticeably more energy per kilometre.",
      verdict: "Not enough data",
      evidence: `Needs ${MIN} drives of 3 km or more in each group; there are ${cold.length} below 0 °C and ${mild.length} between 12 and 26 °C.`,
    });

  // 2. Fast driving uses more than gentle driving.
  const fast = eff.filter((d) => d.speedMax != null && d.speedMax >= 100 && d.km >= 10).map((d) => d.whKm as number);
  const slow = eff.filter((d) => d.speedMax != null && d.speedMax < 70 && d.km >= 10).map((d) => d.whKm as number);
  if (fast.length >= MIN && slow.length >= MIN) {
    const f = avg(fast) as number;
    const s = avg(slow) as number;
    myths.push({
      claim: "Highway speeds use more energy per kilometre than city driving.",
      verdict: f > s * 1.05 ? "Holds in your data" : "Does not hold in your data",
      evidence: `Drives of 10 km or more that reached 100 km/h averaged ${wh(f)} (${fast.length} drives); those that never passed 70 km/h averaged ${wh(s)} (${slow.length} drives). Temperature is not separated out here.`,
    });
  } else
    myths.push({
      claim: "Highway speeds use more energy per kilometre than city driving.",
      verdict: "Not enough data",
      evidence: `Needs ${MIN} drives of 10 km or more in each group; there are ${fast.length} that reached 100 km/h and ${slow.length} that stayed under 70 km/h.`,
    });

  // 3. Short trips are less efficient.
  const short = eff.filter((d) => d.km < 5).map((d) => d.whKm as number);
  const long = eff.filter((d) => d.km >= 20).map((d) => d.whKm as number);
  if (short.length >= MIN && long.length >= MIN) {
    const sh = avg(short) as number;
    const lo = avg(long) as number;
    myths.push({
      claim: "Short trips are less efficient than long ones.",
      verdict: sh > lo * 1.05 ? "Holds in your data" : "Does not hold in your data",
      evidence: `Drives under 5 km averaged ${wh(sh)} (${short.length} drives); drives of 20 km or more averaged ${wh(lo)} (${long.length} drives).`,
    });
  } else
    myths.push({
      claim: "Short trips are less efficient than long ones.",
      verdict: "Not enough data",
      evidence: `Needs ${MIN} drives in each group; there are ${short.length} under 5 km and ${long.length} of 20 km or more.`,
    });

  // 4. Fast charging wastes more than home charging.
  const homeC = charges.filter((c) => c.atHome && c.used > 1);
  const awayC = charges.filter((c) => !c.atHome && c.used > 1);
  const ratio = (cs: typeof charges) =>
    (cs.reduce((a, c) => a + Math.min(c.added, c.used), 0) /
      Math.max(
        0.001,
        cs.reduce((a, c) => a + c.used, 0),
      )) *
    100;
  if (homeC.length >= MIN && awayC.length >= MIN) {
    const h = ratio(homeC);
    const a = ratio(awayC);
    myths.push({
      claim: "Charging away from home (fast charging) wastes more energy than charging at home.",
      verdict: a < h - 1 ? "Holds in your data" : "Does not hold in your data",
      evidence: `At home ${Math.round(h)}% of the energy from the wall reached the battery (${homeC.length} sessions); away ${Math.round(a)}% (${awayC.length} sessions).`,
      href: "/car/energy",
      label: "Charging lab",
    });
  } else
    myths.push({
      claim: "Charging away from home (fast charging) wastes more energy than charging at home.",
      verdict: "Not enough data",
      evidence: `Needs ${MIN} sessions in each group; there are ${homeC.length} at home and ${awayC.length} away.`,
      href: "/car/energy",
      label: "Charging lab",
    });

  // 5. Parked, the battery drains heavily.
  const hours = drain ? drain.months.reduce((a, m) => a + m.hours, 0) : 0;
  const perDay = drain && hours > 0 ? drain.months.reduce((a, m) => a + m.perDayPct * m.hours, 0) / hours : null;
  if (perDay != null && hours >= 24)
    myths.push({
      claim: "A parked electric car loses a lot of charge every day.",
      verdict: perDay < 3 ? "Does not hold in your data" : "Holds in your data",
      evidence: `Over ${Math.round(hours)} recorded parked hours the battery lost about ${perDay.toFixed(1)}% a day (a loss of 3% a day or more is what this check calls a lot).`,
      href: "/charging",
      label: "Charging",
    });
  else
    myths.push({
      claim: "A parked electric car loses a lot of charge every day.",
      verdict: "Not enough data",
      evidence: "Needs at least 24 hours of recorded parked time.",
    });

  // 6. Cold halves the range.
  const deep = eff.filter((d) => d.temp != null && d.temp <= -15 && d.km >= 3).map((d) => d.whKm as number);
  if (deep.length >= MIN && mild.length >= MIN) {
    const dp = avg(deep) as number;
    const m = avg(mild) as number;
    const loss = Math.round((1 - m / dp) * 100);
    myths.push({
      claim: "Deep cold (−15 °C or colder) halves the range.",
      verdict: loss >= 40 ? "Holds in your data" : "Does not hold in your data",
      evidence: `Drives of 3 km or more at −15 °C or colder averaged ${wh(dp)} (${deep.length} drives) against ${wh(m)} between 12 and 26 °C (${mild.length} drives), so the same energy goes about ${loss}% less far. A loss of 40% or more is what this check calls "halves". Short drives include warm-up, so the loss is overstated for long trips.`,
      href: "/winter",
      label: "Winter and range",
    });
  } else
    myths.push({
      claim: "Deep cold (−15 °C or colder) halves the range.",
      verdict: "Not enough data",
      evidence: `Needs ${MIN} drives of 3 km or more in each group; there are ${deep.length} at −15 °C or colder and ${mild.length} between 12 and 26 °C.`,
    });

  // 7. Short winter trips are the least efficient.
  const shortCold = eff.filter((d) => d.km < 5 && d.temp != null && d.temp < 0).map((d) => d.whKm as number);
  const others = eff
    .filter((d) => !(d.km < 5 && d.temp != null && d.temp < 0) && d.temp != null)
    .map((d) => d.whKm as number);
  if (shortCold.length >= MIN && others.length >= MIN) {
    const sc = avg(shortCold) as number;
    const ot = avg(others) as number;
    myths.push({
      claim: "Short trips in winter are the least efficient of all.",
      verdict: sc > ot * 1.1 ? "Holds in your data" : "Does not hold in your data",
      evidence: `Drives under 5 km below 0 °C averaged ${wh(sc)} (${shortCold.length} drives); every other drive with a temperature averaged ${wh(ot)} (${others.length} drives).`,
    });
  } else
    myths.push({
      claim: "Short trips in winter are the least efficient of all.",
      verdict: "Not enough data",
      evidence: `Needs ${MIN} drives in each group; there are ${shortCold.length} under 5 km below 0 °C and ${others.length} others.`,
    });

  // 8. Home charging is cheaper per kWh than away.
  const perKwh = (cs: typeof charges) => {
    const kwh = cs.reduce((a, c) => a + c.used, 0);
    const cost = prices ? cs.reduce((a, c) => a + chargeCost(c, prices, book).cost, 0) : 0;
    return kwh > 0 ? cost / kwh : null;
  };
  const hk = perKwh(homeC);
  const ak = perKwh(awayC);
  if (homeC.length >= MIN && awayC.length >= MIN && hk != null && ak != null && ak > 0) {
    myths.push({
      claim: "Charging at home costs less per kWh than charging away.",
      verdict: hk < ak ? "Holds in your data" : "Does not hold in your data",
      evidence: `At home about ${hk.toFixed(2)} per kWh from the wall (${homeC.length} sessions); away about ${ak.toFixed(2)} (${awayC.length} sessions). Costs are the Journal's estimates from your prices and entries.`,
      href: "/charging",
      label: "Charging",
    });
  } else
    myths.push({
      claim: "Charging at home costs less per kWh than charging away.",
      verdict: "Not enough data",
      evidence: `Needs ${MIN} priced sessions in each group; there are ${homeC.length} at home and ${awayC.length} away.`,
    });

  const tone = {
    "Holds in your data": "text-[var(--good)]",
    "Does not hold in your data": "text-[var(--warn)]",
    "Not enough data": "text-text-3",
  } as const;
  return (
    <div className="grid gap-4">
      <PageHeader title="Myth lab" sub="Common claims about electric cars, checked only against your own records." />
      <ul className="grid gap-3" data-private>
        {myths.map((m) => (
          <li key={m.claim} className="grid gap-1 rounded-xl border bg-surface-1 p-3">
            <p className="font-medium">&ldquo;{m.claim}&rdquo;</p>
            <p className={`text-sm font-semibold ${tone[m.verdict]}`}>{m.verdict}</p>
            <p className="t-subhead text-text-2">{m.evidence}</p>
            {m.href ? (
              <Link
                href={m.href}
                className="press t-footnote inline-flex min-h-11 items-center justify-self-start text-text-2 underline"
              >
                {m.label}
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="t-footnote text-text-2">
        &ldquo;Holds in your data&rdquo; describes these records only; it is not a general rule and does not control for
        everything else (weather, speed, road). A claim needs at least five records in each group before it is judged.
      </p>
    </div>
  );
}
