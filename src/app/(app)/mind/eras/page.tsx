import { cookies } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/kit/card";
import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { getEraTimeline } from "@/server/eras";
import { today } from "@/server/journal-data";
import { setTimeOptions } from "../../_components/rewind-action";
import { EraForm } from "./form";

export default async function ErasPage() {
  const jar = await cookies();
  const demo = jar.get("demo")?.value === "1";
  const timeline = demo ? null : await getEraTimeline().catch(() => null);
  const enabled = jar.get("journal-time-rail")?.value === "on";
  return <div className="grid gap-4">
    <PageHeader title="Eras" sub="Name chapters in the car’s recorded history." />
    {demo ? <p>Eras are hidden in Demo.</p> : !timeline ? <p role="alert">The era timeline is unavailable.</p> : <DiscreetPanel>
      <form action={setTimeOptions}>
        <button type="submit" className="min-h-11 rounded-xl border px-3" name="time-rail" value={enabled ? "off" : "on"}>{enabled ? "Hide eras and Time rail" : "Show eras and Time rail"}</button>
      </form>
      {timeline.eras.map((era) => <Card key={era.id} title={era.name} subtitle={`${era.day} · ${era.source}`}><EraForm era={era} today={today()} /></Card>)}
      <Card title="New era"><EraForm today={today()} /></Card>
    </DiscreetPanel>}
  </div>;
}
