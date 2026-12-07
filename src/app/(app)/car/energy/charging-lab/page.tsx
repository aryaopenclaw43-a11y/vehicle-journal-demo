import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { getEfficiencyByPlace, getSessionDetail, type SessionDetail } from "@/server/charging-extra";
import { type Charge, getCharges } from "@/server/journal-data";

export const metadata: Metadata = { title: "Charging lab" };
const COLORS = ["var(--accent)", "var(--info)", "var(--good)"];
const STROKES = ["none", "8 4", "2 3"];
const describe = (session: Charge) => `${session.day} · ${session.kind} · ${session.startPct}–${session.endPct}%`;

function powerAtLevel(points: SessionDetail["points"], low: number, high: number) {
  let duration = 0;
  let powerMinutes = 0;
  for (const [index, point] of points.entries()) {
    const next = points[index + 1];
    if (!next || point.kw == null || point.pct == null || point.pct < low || point.pct >= high) continue;
    const minutes = next.t - point.t;
    if (minutes <= 0 || minutes > 5) continue;
    duration += minutes;
    powerMinutes += point.kw * minutes;
  }
  return duration > 0 ? powerMinutes / duration : null;
}

export default async function ChargingLab({ searchParams }: { searchParams: Promise<{ session?: string | string[] }> }) {
  const [query, jar] = await Promise.all([searchParams, cookies()]);
  const header = <PageHeader title="Charging lab" actions={<Link href="/car/energy" className="inline-flex min-h-11 items-center rounded-lg border px-3 text-champagne">Energy</Link>} />;
  if (jar.get("demo")?.value === "1") return <div className="grid gap-4">{header}<p>Charging readings are hidden in Demo.</p></div>;
  const [charges, efficiency] = await Promise.all([getCharges(), getEfficiencyByPlace(null).catch(() => null)]);
  const recent = [...charges].reverse().slice(0, 60);
  const allowed = new Set(charges.map(({ id }) => id));
  const requested = Array.isArray(query.session) ? query.session : query.session ? [query.session] : [];
  const ids = [...new Set(requested.map(Number).filter((id) => Number.isSafeInteger(id) && allowed.has(id)))].slice(0, 3);
  const selected = query.session === undefined ? recent.slice(0, 2).map(({ id }) => id) : ids;
  const loaded = await Promise.all(selected.map((id) => getSessionDetail(id).catch(() => null)));
  const sessions = loaded.flatMap((detail, i) => {
    const charge = charges.find(({ id }) => id === selected[i]);
    return detail && charge ? [{ detail, charge, slot: i }] : [];
  });
  const maxTime = Math.max(1, ...sessions.map(({ detail }) => detail.points.at(-1)?.t ?? 0));
  const maxPower = Math.max(1, ...sessions.map(({ detail }) => detail.points.reduce((max, point) => Math.max(max, point.kw ?? 0), 0)));
  const x = (minute: number) => 42 + minute / maxTime * 544;
  const y = (power: number) => 170 - power / maxPower * 148;
  const hasPower = sessions.some(({ detail }) => detail.points.some(({ kw }) => kw !== null));
  return (
    <div className="grid gap-4">
      {header}
      <DiscreetPanel>
        {recent.length ? (
          <form className="grid gap-3 rounded-xl border bg-surface-1 p-4">
            <div className="grid gap-2 sm:grid-cols-3">
              {[0, 1, 2].map((index) => {
                const prior = charges.find(({ id }) => id === selected[index]);
                const options = prior && !recent.some(({ id }) => id === prior.id) ? [prior, ...recent] : recent;
                return <label key={index} className="grid min-w-0 gap-1 text-sm">Session {index + 1}
                  <select name="session" defaultValue={selected[index] ?? ""} className="min-h-11 w-full rounded-lg border bg-surface-2 px-2">
                    <option value="">None</option>
                    {options.map((item) => <option key={item.id} value={item.id}>{describe(item)}</option>)}
                  </select>
                </label>;
              })}
            </div>
            <button type="submit" className="min-h-11 justify-self-start rounded-lg border px-3">Compare sessions</button>
          </form>
        ) : <p>No charging sessions have been recorded.</p>}
        {sessions.length < selected.length && <p role="status" className="text-sm text-text-2">Some selected sessions could not be loaded. Try comparing them again.</p>}
        {sessions.length > 0 && !hasPower && <p className="text-sm text-text-2">No charger power was recorded for these sessions.</p>}
        {hasPower && (
          <svg role="img" aria-label="Overlay of recorded charger power in kilowatts against elapsed minutes" viewBox="0 0 600 200" className="w-full rounded-xl border bg-surface-1">
            {[0, 0.5, 1].map((fraction) => <g key={fraction}>
              <line x1={42} x2={586} y1={y(fraction * maxPower)} y2={y(fraction * maxPower)} stroke="var(--separator)" />
              <text x="39" y={y(fraction * maxPower) + 4} textAnchor="end" fill="var(--text-2)" fontSize="12">{Math.round(fraction * maxPower)}</text>
            </g>)}
            {sessions.map(({ detail, slot }) => {
              const path = detail.points.map(({ t, kw }, index) => {
                if (kw == null) return "";
                const previous = detail.points[index - 1];
                const command = previous && previous.kw != null && t - previous.t <= 5 ? "L" : "M";
                return `${command}${x(t).toFixed(1)},${y(kw).toFixed(1)}`;
              }).join(" ");
              return <path key={detail.id} d={path} stroke={COLORS[slot]} strokeDasharray={STROKES[slot]} fill="none" strokeWidth="2.5" />;
            })}
            <text x="42" y="191" fill="var(--text-2)" fontSize="12">0 min</text>
            <text x="586" y="191" textAnchor="end" fill="var(--text-2)" fontSize="12">{`${Math.round(maxTime)} min`}</text>
          </svg>
        )}
        {sessions.length > 0 && <ul className="grid gap-2 sm:grid-cols-3">
          {sessions.map(({ detail, charge, slot }) => (
            <li key={charge.id} className="min-w-0 rounded-xl border bg-surface-1 p-3">
              <Link href={`/charging/${charge.id}`} className="inline-flex min-h-11 items-center gap-2 font-semibold text-champagne underline">
                <svg aria-hidden="true" width="28" height="8" viewBox="0 0 28 8">
                  <line x1="0" x2="28" y1="4" y2="4" stroke={COLORS[slot]} strokeDasharray={STROKES[slot]} strokeWidth="2.5" />
                </svg>
                Session {slot + 1}
              </Link>
              <p className="text-sm text-text-2">{describe(charge)}{charge.outsideTemp != null && ` · ${Math.round(charge.outsideTemp)} °C outside`}</p>
              <dl className="mt-2 grid gap-1 text-sm">
                {[[0, 20], [20, 50], [50, 80], [80, 101]].map(([low, high]) => {
                  const power = powerAtLevel(detail.points, low, high);
                  return <div key={low} className="flex justify-between gap-2"><dt>{`${low}–${Math.min(100, high)}%`}</dt><dd>{power === null ? "No reading" : `${power.toFixed(1)} kW`}</dd></div>;
                })}
              </dl>
            </li>
          ))}
        </ul>}
        <p className="text-sm text-text-2">Power by battery level is time-weighted across recorded intervals of up to five minutes. Temperature is the recorded outside temperature for each session. Battery temperature is unavailable in this data.</p>
        <section className="grid gap-2 rounded-xl border bg-surface-1 p-4" aria-labelledby="charging-place-efficiency">
          <h2 id="charging-place-efficiency" className="t-title-3">Wall-to-battery efficiency by place</h2>
          <p className="text-sm text-text-2">Battery energy divided by wall energy for completed sessions that recorded both.</p>
          {efficiency === null ? <p role="status">Place efficiency is temporarily unavailable.</p>
            : efficiency.length === 0 ? <p>No completed sessions have both energy readings.</p>
              : <ul className="divide-y divide-separator">
                {efficiency.map((place) => <li key={place.place} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm">
                  <span className="min-w-0 break-words">{place.place}</span>
                  <span className="tabular-nums">{(place.efficiency * 100).toFixed(1)}% · {place.n} {place.n === 1 ? "session" : "sessions"}</span>
                </li>)}
              </ul>}
        </section>
      </DiscreetPanel>
    </div>
  );
}
