import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { fitWeatherEfficiency, weatherIndex } from "@/lib/weather-efficiency";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { getPhantomDrain } from "@/server/charging-extra";
import { getAllDrives } from "@/server/drive-data";
import { getPreheat, getPreheatRuns } from "@/server/health-extra";
import { getCharges, TZ } from "@/server/journal-data";
import { getCarSnapshot } from "@/server/snapshot";

import { LeaveCalculator } from "./leave";

export const metadata: Metadata = { title: "Where every kWh went" };
export const dynamic = "force-dynamic";

const PERIODS = [30, 90, 365] as const;

/**
 * Where every kWh went (work order 8, item 86, first version): a hand-written flow diagram for the last 30, 90 or 365 days.
 * Left: energy taken from the wall (home and fast charging, as the charger recorded it). Middle: the part that reached the battery, and the loss on the way.
 * Right: driving (distance times the drive's recorded Wh per km, an estimate based on the car's rated range) and everything else (parked drain, heating and cooling,
 * and any change in the battery's level), which is simply what is left, not measured. Every number is a sum of the records the other pages use.
 */
export default async function EnergyPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const sp = await searchParams;
  const days = (PERIODS as readonly number[]).includes(Number(sp.days)) ? Number(sp.days) : 90;
  const since = Date.now() - days * 86_400_000;
  const [charges, drives, drain, snapshot, preheat, preheatRuns] = await Promise.all([
    getCharges().catch(() => []), getAllDrives().catch(() => []), getPhantomDrain().catch(() => null),
    getCarSnapshot(), getPreheat().catch(() => null), getPreheatRuns(new Date(since)).catch(() => []),
  ]);
  // Charging lab (item 87): wall-to-battery efficiency and average power for each place, over the same period.
  const places = new Map<string, { n: number; used: number; added: number; hours: number }>();
  for (const c of charges.filter((x) => x.start.getTime() >= Date.now() - days * 86_400_000)) {
    const k = c.atHome ? "Home" : (c.place ?? "Away");
    const e = places.get(k) ?? { n: 0, used: 0, added: 0, hours: 0 };
    e.n += 1;
    e.used += c.used;
    e.added += Math.min(c.added, c.used > 0 ? c.used : c.added);
    e.hours += c.minutes / 60;
    places.set(k, e);
  }
  const lab = [...places].sort((a, b) => b[1].used - a[1].used);
  const parked = drain?.stretches.filter((stretch) => stretch.from.getTime() >= since) ?? [];
  const arrivals = new Map(drives.map((drive) => [drive.id, drive.to?.split(",")[0]]));
  const audit = (by: (stretch: (typeof parked)[number]) => string) =>
    [...Map.groupBy(parked, by)].sort(([a], [b]) => a.localeCompare(b)).map(([label, rows]) => {
      const measured = rows.filter(({ lostKm }) => lostKm !== null);
      return { label, count: measured.length, total: rows.length, km: measured.reduce((sum, { lostKm }) => sum + (lostKm ?? 0), 0) };
    });
  const temperatureBand = (temp: number | null) => {
    if (temp == null) return "Temperature unavailable";
    if (temp < -15) return "Below −15 °C";
    if (temp < 0) return "−15 °C to below 0 °C";
    if (temp < 15) return "0 °C to below 15 °C";
    return "15 °C and warmer";
  };
  const parkedGroups = [
    { label: "By month of arrival", rows: audit(({ from }) => from.toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 7)) },
    { label: "By temperature at arrival", rows: audit(({ temp }) => temperatureBand(temp)) },
    { label: "By place", rows: audit(({ driveId }) => arrivals.get(driveId) ?? "Place unavailable") },
  ];
  const preheatGroups = [...Map.groupBy(preheatRuns, ({ temp }) => temperatureBand(temp))].map(([label, rows]) => ({
    label, n: rows.length, minutes: rows.reduce((sum, row) => sum + row.minutes, 0) / rows.length,
  }));
  const preheatMax = Math.max(1, ...preheatGroups.map(({ minutes }) => minutes));
  const cs = charges.filter((c) => c.start.getTime() >= since);
  const home = cs.filter((c) => c.atHome).reduce((a, c) => a + c.used, 0);
  const fast = cs.filter((c) => !c.atHome).reduce((a, c) => a + c.used, 0);
  const wall = home + fast;
  const added = cs.reduce((a, c) => a + Math.min(c.added, c.used > 0 ? c.used : c.added), 0);
  const loss = Math.max(0, wall - added);
  const driving = drives.filter((d) => d.start.getTime() >= since && d.whKm != null).reduce((a, d) => a + (d.whKm as number) * d.km / 1000, 0);
  const other = Math.max(0, added - driving);
  const over = driving > added; // more driving energy than charging: the battery level fell
  const kwh = (n: number) => `${n.toFixed(n < 10 ? 1 : 0)} kWh`;

  const W = 600;
  const H = 240;
  const total = Math.max(wall, driving + loss, 1);
  const scale = (H - 60) / total;
  const colX = [10, 250, 480];
  const bw = 16;
  type Band = { y0: number; y1: number; x0: number; x1: number; h: number; color: string; label: string };
  const nodes = {
    home: { x: colX[0], y: 20, h: home * scale, color: "#6fae8c", label: `Home charging ${kwh(home)}` },
    fast: { x: colX[0], y: 20 + home * scale + 14, h: fast * scale, color: "#d9a05b", label: `Fast charging ${kwh(fast)}` },
    battery: { x: colX[1], y: 20, h: added * scale, color: "#d8c29d", label: `Into the battery ${kwh(added)}` },
    loss: { x: colX[1], y: 20 + added * scale + 14, h: loss * scale, color: "#8a5a4a", label: `Lost as heat in charging ${kwh(loss)}` },
    driving: { x: colX[2], y: 20, h: Math.min(driving, added) * scale, color: "#7fa8d9", label: `Driving ${kwh(driving)}` },
    other: { x: colX[2], y: 20 + Math.min(driving, added) * scale + 14, h: other * scale, color: "#9a968e", label: `Everything else ${kwh(other)}` },
  };
  const flow = (a: { x: number; y: number; h: number }, ay: number, b: { x: number; y: number }, by: number, h: number, color: string): Band & { d: string } => {
    const x0 = a.x + bw;
    const x1 = b.x;
    const mx = (x0 + x1) / 2;
    return { y0: ay, y1: by, x0, x1, h, color, label: "", d: `M${x0} ${ay} C${mx} ${ay} ${mx} ${by} ${x1} ${by} L${x1} ${by + h} C${mx} ${by + h} ${mx} ${ay + h} ${x0} ${ay + h} Z` };
  };
  const bands = [
    flow(nodes.home, nodes.home.y, nodes.battery, nodes.battery.y, Math.min(home, added) * scale, nodes.home.color),
    flow(nodes.fast, nodes.fast.y, nodes.battery, nodes.battery.y + Math.min(home, added) * scale, Math.max(0, added - Math.min(home, added)) * scale, nodes.fast.color),
    flow(nodes.fast, nodes.fast.y + Math.max(0, added - Math.min(home, added)) * scale, nodes.loss, nodes.loss.y, Math.max(0, fast - Math.max(0, added - Math.min(home, added))) * scale, "#8a5a4a"),
    flow(nodes.battery, nodes.battery.y, nodes.driving, nodes.driving.y, Math.min(driving, added) * scale, nodes.driving.color),
    flow(nodes.battery, nodes.battery.y + Math.min(driving, added) * scale, nodes.other, nodes.other.y, other * scale, nodes.other.color),
  ];
  // Fair comparison (item 92): fit energy per km against outside temperature over every drive of 3 km or more, then divide each drive by what that fit expects for its
  // temperature. 100 means "as efficient as the weather predicts"; below 100 is better than expected. A straight line is a rough model (short drives, speed and wind are
  // not in it), so this is a comparison between months, not a score.
  const weatherFit = fitWeatherEfficiency(drives);
  const byMonth = new Map<string, { sum: number; n: number }>();
  if (weatherFit) for (const drive of drives) {
    const index = weatherIndex(weatherFit, drive);
    if (index === null) continue;
    const month = drive.start.toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 7);
    const record = byMonth.get(month) ?? { sum: 0, n: 0 };
    record.sum += index;
    record.n += 1;
    byMonth.set(month, record);
  }
  const fair = [...byMonth].map(([month, record]) => ({ month, index: record.sum / record.n, n: record.n }))
    .sort((a, b) => a.month.localeCompare(b.month));
  return (
    <div className="grid gap-4">
      <PageHeader title="Where every kWh went" sub={`The last ${days} days of charging and driving, as a flow.`} />
      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <Link key={p} href={`/car/energy?days=${p}`} aria-current={p === days ? "page" : undefined} className="press min-h-11 rounded-full border px-4 py-2 text-sm aria-[current=page]:border-champagne aria-[current=page]:text-champagne">
            {p} days
          </Link>
        ))}
      </nav>
      {cs.length === 0 ? (
        <p className="t-subhead text-text-2">No charging was recorded in this period, so there is no flow to draw.</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(16rem,2fr)]">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl border bg-surface-1" role="img" aria-label={`Energy flow: ${kwh(wall)} from the wall, ${kwh(added)} into the battery, ${kwh(loss)} lost, ${kwh(driving)} driving, ${kwh(other)} everything else`}>
            {bands.map((b, i) => (b.h > 0.3 ? <path key={i} d={b.d} fill={b.color} opacity="0.38" /> : null))}
            {Object.entries(nodes).map(([k, n]) =>
              n.h > 0.3 ? (
                <g key={k}>
                  <rect x={n.x} y={n.y} width={bw} height={Math.max(2, n.h)} rx="3" fill={n.color} />
                  <text x={n.x + (n.x > 400 ? -6 : bw + 6)} y={n.y + Math.max(2, n.h) / 2 + 3} textAnchor={n.x > 400 ? "end" : "start"} fontSize="10" fill="currentColor" className="text-text-1">
                    {n.label}
                  </text>
                </g>
              ) : null,
            )}
          </svg>
          <div className="rounded-[18px] border bg-surface-1 p-4">
            <table className="w-full text-sm tabular-nums">
              <caption className="mb-2 text-left font-semibold">Energy over the last {days} days</caption>
              <thead><tr><th scope="col" className="text-left">Measure</th><th scope="col" className="text-right">kWh</th></tr></thead>
              <tbody>{[
                ["From the wall", wall], ["At home", home], ["Away", fast], ["Into the battery", added],
                ["Charging loss", loss], ["Driving estimate", driving], ["Unallocated estimate", other],
              ].map(([label, value]) => <tr key={label} className="border-t">
                <th scope="row" className="py-2 text-left font-normal">{label}</th>
                <td className="text-right">{Number(value).toLocaleString("en-CA", { maximumFractionDigits: 1 })}</td>
              </tr>)}</tbody>
            </table>
            <p className="mt-2 text-sm text-text-2">{over ? "Driving used more than was charged over this period." : "The unallocated estimate includes parked drain, climate and changes in battery level."}</p>
          </div>
        </div>
      )}
      <section aria-label="Fair comparison" className="grid gap-2">
        <h2 className="t-title-3">Fair comparison</h2>
        {fair.length ? (
          <>
            <ul className="grid gap-1 text-sm" data-private>
              {fair.map((m) => (
                <li key={m.month} className="flex items-center gap-3 rounded-lg border bg-surface-1 px-3 py-2">
                  <span className="w-20 shrink-0 font-medium">{m.month}</span>
                  <span className="relative h-3 flex-1 overflow-hidden rounded bg-surface-3" aria-hidden="true">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-text-3" />
                    <span className="absolute inset-y-0 rounded" style={{ left: m.index < 100 ? `${50 - Math.min(50, (100 - m.index) * 1.25)}%` : "50%", width: `${Math.min(50, Math.abs(m.index - 100) * 1.25)}%`, background: m.index < 100 ? "var(--good)" : "var(--warn)" }} />
                  </span>
                  <span className="w-28 shrink-0 text-right text-text-2">
                    {Math.round(m.index)} <span className="text-xs">({m.n} {m.n === 1 ? "drive" : "drives"})</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="t-footnote text-text-2">
              100 means as efficient as the weather predicts. Below 100 used less energy than the temperature would suggest; above 100 used more. Built from every drive of 3 km or more: a straight line of energy per km against outside temperature ({weatherFit?.slope.toFixed(1)} Wh/km for each degree), then each drive divided by what that line expects. It is a rough model with no speed or wind in it, so compare months with each other rather than reading one month as a grade.
            </p>
          </>
        ) : (
          <p className="t-subhead text-text-2">Not enough drives with a recorded temperature yet (it needs at least 20 drives of 3 km or more).</p>
        )}
      </section>
      <section aria-labelledby="preheat-history" className="grid gap-2">
        <h2 id="preheat-history" className="t-title-3">Preheat history</h2>
        <p className="text-sm text-text-2">Average time between the first active reading and the next inactive reading. The chart uses runs with a recorded start and stop, with no gap over 30 minutes. Cabin energy has no separate meter in these records.</p>
        {preheatGroups.length ? (
          <ul className="grid gap-2" aria-label="Average preheat duration by temperature">
            {preheatGroups.map(({ label, minutes, n }) => (
              <li key={label} className="grid gap-1 rounded-xl border bg-surface-1 p-3 text-sm">
                <span className="font-medium">{label}</span>
                <span className="text-text-2">{minutes.toFixed(1)} min · {n} {n === 1 ? "run" : "runs"}</span>
                <span aria-hidden="true" className="h-2 rounded bg-surface-3"><span className="block h-full rounded bg-champagne" style={{ width: `${minutes / preheatMax * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-text-2">No complete preheat runs recorded for this period.</p>}
        {preheat && <p className="text-sm text-text-2">At the configured {preheat.kw.toFixed(1)} kW warming estimate, ten minutes would use {(preheat.kw / 6).toFixed(2)} kWh. <Link href="/winter" className="inline-flex min-h-11 items-center text-champagne underline">Open Winter estimates</Link></p>}
      </section>
      <section aria-label="Charging lab" className="grid gap-2">
        <h2 className="t-title-3">Charging lab</h2>
        <Link href="/car/energy/charging-lab" className="inline-flex min-h-11 w-fit items-center text-champagne underline">Compare charging curves</Link>
        {lab.length ? (
          <ul className="grid gap-1 text-sm" data-private>
            {lab.map(([name, e]) => (
              <li key={name} className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-lg border bg-surface-1 px-3 py-2">
                <span className="font-medium">{name}</span>
                <span className="text-text-2">
                  {e.n} {e.n === 1 ? "session" : "sessions"} · {kwh(e.used)} from the wall · {e.used > 0 ? `${Math.round((e.added / e.used) * 100)}% reached the battery` : "no figure"} · about {e.hours > 0 ? `${(e.added / e.hours).toFixed(1)} kW` : "n/a"} on average
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-subhead text-text-2">No charging in this period.</p>
        )}
        <p className="t-footnote text-text-2">Efficiency is energy added to the battery divided by energy taken from the wall, as the charger recorded both. Average power is energy added over the session time, so it includes the slow top-up at the end.</p>
      </section>
      <section aria-label="Parked-away forecast" className="grid gap-2">
        <h2 className="t-title-3">Leaving the car</h2>
        <LeaveCalculator snapshot={snapshot} samples={parked.map(({ hours, lostPct, temp }) => ({ hours, lostPct, temp }))} />
      </section>
      <section aria-labelledby="parked-audit" className="grid gap-2">
        <h2 id="parked-audit" className="t-title-3">Parked energy audit</h2>
        <p className="text-sm text-text-2">Shows decreases in rated range between recorded drives, for stops of 3 hours to 10 days without a recorded charge. These readings can also change with temperature or recording gaps. Sentry activity is unavailable in these records.</p>
        {parked.length ? (
          <DiscreetPanel>
            <div className="grid gap-2 md:grid-cols-3">
              {parkedGroups.map(({ label, rows }) => (
                <details key={label} className="min-w-0 rounded-xl border bg-surface-1 px-3 pb-1">
                  <summary className="min-h-11 cursor-pointer py-2 font-medium">{label}</summary>
                  <dl className="grid gap-2 pb-2 text-sm">
                    {rows.map((row) => <div key={row.label} className="border-t pt-2 [overflow-wrap:anywhere]">
                      <dt className="font-medium">{row.label}</dt>
                      <dd className="text-text-2">{row.count > 0 ? `${row.km.toFixed(1)} km rated range lost` : "Rated range unavailable"} · {row.count} of {row.total} stops measured</dd>
                    </div>)}
                  </dl>
                </details>
              ))}
            </div>
          </DiscreetPanel>
        ) : <p className="text-sm text-text-2">No qualifying parked intervals in this period.</p>}
      </section>
    </div>
  );
}
