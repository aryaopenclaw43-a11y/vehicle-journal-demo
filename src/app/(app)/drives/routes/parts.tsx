import Link from "next/link";
import { Card, InfoButton } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { TZ } from "@/server/journal-data";
import type { DriveItem } from "@/server/drives";
import { groupJourneys, median, type RouteGroup } from "@/server/route-library";

export const control = "press inline-flex min-h-11 items-center rounded-xl border px-3 hover:bg-surface-2";
export const when = (d: Date) => d.toLocaleString("en-CA", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
export const energy = (d: DriveItem) => d.whKm == null ? null : d.whKm * d.km / 1000;
export const display = (n: number | null, unit: string) => n == null ? "Not recorded" : `${n.toLocaleString("en-CA", { maximumFractionDigits: 2 })} ${unit}`;
export const span = (n: number) => n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${n % 60} min`;

export function metrics(group: RouteGroup) {
  const times = group.runs.map(({ drive }) => drive.minutes).filter((n) => n > 0);
  const estimates = group.runs.flatMap(({ drive }) => energy(drive) ?? []);
  return {
    fastest: times.length ? Math.min(...times) : null, slowest: times.length ? Math.max(...times) : null, time: median(times),
    low: estimates.length ? Math.min(...estimates) : null, high: estimates.length ? Math.max(...estimates) : null,
    energy: median(estimates), energyCount: estimates.length, timeCount: times.length,
  };
}

export function RouteMetrics({ group }: { group: RouteGroup }) {
  const m = metrics(group);
  return <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
    <div><dt className="text-sm text-text-2">Median time · {m.timeCount} runs</dt><dd>{display(m.time, "min")}</dd></div>
    <div><dt className="text-sm text-text-2">Fastest to slowest</dt><dd>{m.fastest == null ? "Not recorded" : `${m.fastest}–${m.slowest} min`}</dd></div>
    <div><dt className="text-sm text-text-2">Median energy estimate · {m.energyCount} runs</dt><dd>{display(m.energy, "kWh")}</dd></div>
    <div><dt className="text-sm text-text-2">Lowest to highest energy estimate</dt><dd>{m.low == null ? "Not available" : `${m.low.toFixed(2)}–${m.high?.toFixed(2)} kWh`}</dd></div>
  </dl>;
}

export function Journeys({ drives, gap, matches }: { drives: DriveItem[]; gap: number; matches?: Set<number> }) {
  const groups = groupJourneys(drives, gap).filter((group) => !matches || group.some((d) => matches.has(d.id)));
  return <DiscreetPanel>
    <Card title="Journeys" info={<InfoButton title="How journeys are grouped"><p>Recorded drives are joined when the stop is shorter than {gap} minutes. Elapsed time includes those stops. Distance is the sum of the saved drive distances.</p></InfoButton>}>
      {!groups.length ? <p className="text-text-2">No recorded drives in this period.</p> : <ul className="grid gap-2">{groups.map((group) => {
        const start = group[0], end = group[group.length - 1];
        return <li key={start.id} className="min-w-0 rounded-xl border px-3">
          <details>
            <summary className="min-h-11 cursor-pointer py-2 [overflow-wrap:anywhere]">
              <strong>{[start.from, ...group.map((d) => d.to)].filter(Boolean).join(" → ") || "Unnamed outing"}</strong>
              <span className="block text-sm text-text-2">{when(start.start)} · {group.length} {group.length === 1 ? "drive" : "drives"} · {span(Math.round((+end.end - +start.start) / 60_000))} · {group.reduce((sum, d) => sum + d.km, 0).toFixed(1)} km</span>
            </summary>
            <ul className="grid pb-2">{group.map((d, i) => <li key={d.id}>
              {i > 0 && <p className="text-sm text-text-2">Stopped for {span(Math.round((+d.start - +group[i - 1].end) / 60_000))}</p>}
              <Link href={`/drives/${d.id}`} className="inline-flex min-h-11 items-center text-champagne hover:underline">Drive {i + 1} · {when(d.start)}</Link>
            </li>)}</ul>
          </details>
        </li>;
      })}</ul>}
    </Card>
  </DiscreetPanel>;
}
