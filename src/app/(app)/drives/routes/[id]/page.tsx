import { notFound } from "next/navigation";
import Link from "next/link";
import { cookies } from "next/headers";
import { Card, InfoButton } from "@/components/kit";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { PageHeader } from "@/components/page-header";
import { getRouteLibrary, median, sameEnds, type RouteGroup } from "@/server/route-library";
import { Signature } from "@/components/route-signature";
import { routeMark } from "@/lib/route-signature";
import { control, display, energy, metrics, RouteMetrics, when } from "../parts";
import { RenameRoute } from "./rename";

function Trend({ group }: { group: RouteGroup }) {
  const runs = group.runs.filter(({ drive }) => drive.minutes > 0);
  if (runs.length < 2) return <p className="text-text-2">Two recorded durations are needed to draw a trend.</p>;
  const times = runs.map(({ drive }) => drive.minutes);
  const lo = Math.min(...times), hi = Math.max(...times);
  const first = +runs[0].drive.start, last = +runs[runs.length - 1].drive.start;
  const points = runs.map(({ drive }, i) => [12 + 336 * (last === first ? i / (runs.length - 1) : (+drive.start - first) / (last - first)), hi === lo ? 48 : 82 - 68 * (drive.minutes - lo) / (hi - lo)]);
  const half = Math.floor(times.length / 2);
  return <>
    <svg className="mx-auto h-28 w-full max-w-xl text-champagne" viewBox="0 0 360 96" role="img" aria-label={`Recorded travel times over time, ${lo} to ${hi} minutes`}>
      <polyline points={points.map((p) => p.join(",")).join(" ")} stroke="currentColor" strokeWidth="2" fill="none" />
      {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="currentColor" />)}
    </svg>
    <p className="text-sm text-text-2">Earlier half: {display(median(times.slice(0, half)), "min")} median · Later half: {display(median(times.slice(half)), "min")} median.</p>
  </>;
}

function Verdict({ a, b }: { a: RouteGroup; b: RouteGroup }) {
  const x = metrics(a), y = metrics(b);
  const t = x.time != null && y.time != null && Math.min(x.timeCount, y.timeCount) >= 3 ? y.time - x.time : null;
  const e = x.energy != null && y.energy != null && x.energy > 0 && Math.min(x.energyCount, y.energyCount) >= 3 ? Math.round(100 * (y.energy / x.energy - 1)) : null;
  if (t == null && e == null) return <p className="text-sm text-text-2">At least three comparable runs per way are needed for a verdict.</p>;
  return <p className="text-sm">Compared with this route, the alternate was {t == null ? "too lightly sampled to compare time" : t === 0 ? "tied for median time" : `${Math.abs(t)} min ${t > 0 ? "slower" : "faster"} at the median`}{e != null ? ` and used ${e === 0 ? "about the same estimated energy" : `${Math.abs(e)}% ${e > 0 ? "more" : "less"} estimated energy`}` : ""}.</p>;
}

export default async function RouteDetail({ params }: { params: Promise<{ id: string }> }) {
  const [route, jar] = await Promise.all([params, cookies()]);
  const id = Number(route.id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const demo = jar.get("demo")?.value === "1";
  const library = demo ? null : await getRouteLibrary().catch(() => null);
  const group = library?.find((g) => g.id === id);
  if (library && !group) notFound();
  return <div className="grid gap-4">
    <PageHeader title="Route details" actions={<Link className={control} href="/drives/routes">Route library</Link>} />
    {demo ? <p>Routes are hidden in Demo.</p> : !group ? <p role="alert">The track index is unavailable. Try again later.</p> : <DiscreetPanel>
      <Card info={<InfoButton title="Route measures"><p>Durations are saved drive times. Estimated energy is saved range-based Wh/km times distance, divided by 1,000. Missing values are excluded.</p></InfoButton>}>
        <div className="grid gap-3">
          <div className="flex min-w-0 items-center gap-3"><Signature mark={routeMark(group.id, group.seed.cells)} /><h2 className="t-headline min-w-0 [overflow-wrap:anywhere]">{group.name}</h2></div>
          <RouteMetrics group={group} />
          <div id="route-name" className="scroll-mt-36"><RenameRoute id={group.id} name={group.name} /></div>
        </div>
      </Card>
      <Card title="Time over recorded runs"><Trend group={group} /></Card>
      <Card title="Which way is better?" subtitle="Other repeated routes between these places">
        {library?.some((r) => r.id !== id && sameEnds(group.seed, r.seed)) ? <div className="grid gap-4">{library.filter((r) => r.id !== id && sameEnds(group.seed, r.seed)).map((alt) => <div className="grid gap-2 border-b pb-3" key={alt.id}>
          <Link className="inline-flex min-h-11 items-center text-champagne [overflow-wrap:anywhere]" href={`/drives/routes/${alt.id}`}>{alt.name}</Link>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border p-3"><p className="mb-2 font-semibold">This route</p><RouteMetrics group={group} /></div>
            <div className="rounded-xl border p-3"><p className="mb-2 font-semibold">Alternate route</p><RouteMetrics group={alt} /></div>
          </div>
          <Verdict a={group} b={alt} />
        </div>)}</div> : <p className="text-text-2">No alternate way has two matching runs yet.</p>}
      </Card>
      <Card title={`Recorded runs · ${group.runs.length}`}>
        <ul className="grid gap-2">{[...group.runs].reverse().map(({ drive }) => <li key={drive.id}>
          <Link className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-xl border px-3 py-1 hover:bg-surface-2" href={`/drives/${drive.id}`}>
            <span>{when(drive.start)}</span><span className="text-sm text-text-2">{drive.minutes > 0 ? display(drive.minutes, "min") : "Time unavailable"} · {display(energy(drive), "kWh")} {energy(drive) != null ? "estimate" : ""}</span>
          </Link>
        </li>)}</ul>
      </Card>
    </DiscreetPanel>}
  </div>;
}
