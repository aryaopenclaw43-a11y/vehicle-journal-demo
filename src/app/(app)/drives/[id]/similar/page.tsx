import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { Card, InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { getSimilarRuns } from "@/server/route-library";
import { control, display, energy, when } from "../../routes/parts";

export default async function Similar({ params }: { params: Promise<{ id: string }> }) {
  const [route, jar] = await Promise.all([params, cookies()]);
  const id = Number(route.id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const demo = jar.get("demo")?.value === "1";
  const result = demo ? null : await getSimilarRuns(id).catch(() => "unavailable" as const);
  return <div className="grid gap-4">
    <PageHeader title="More like this" info={<InfoButton title="Similarity"><p>Ranks earlier drives between nearby endpoints by overlap of recorded 40 m cells (75%), distance (15%) and Demo region hour of day (10%). Energy estimates are based on saved Wh/km and distance.</p></InfoButton>} actions={<Link className={control} href={`/drives/${id}`}>Back to drive</Link>} />
    {demo ? <p>Similar drives are hidden in Demo.</p> : <DiscreetPanel><Card>
      {result === "unavailable" ? <p role="alert">The track index is unavailable. Try again later.</p> : !result?.matches.length ? <p className="text-text-2">No comparable earlier drives were found in the track index.</p> : <ul className="grid gap-2">
        {result.matches.map(({ drive, shared }) => {
          const base = energy(result.drive), other = energy(drive);
          const dt = drive.minutes - result.drive.minutes;
          return <li key={drive.id}><Link className="grid min-h-11 rounded-xl border px-3 py-2 hover:bg-surface-2" href={`/drives/${drive.id}`}>
            <strong>{when(drive.start)}</strong>
            <span className="text-sm text-text-2">{Math.round(shared * 100)}% shared cells · {display(drive.km, "km")}{Math.min(drive.minutes, result.drive.minutes) > 0 ? ` · ${dt === 0 ? "Same time" : `${Math.abs(dt)} min ${dt > 0 ? "slower" : "faster"}`}` : ""}{base != null && other != null ? ` · ${other >= base ? "+" : "−"}${display(Math.abs(other - base), "kWh")} estimate` : ""}</span>
          </Link></li>;
        })}
      </ul>}
    </Card></DiscreetPanel>}
  </div>;
}
