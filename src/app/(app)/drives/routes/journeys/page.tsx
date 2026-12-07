import { cookies } from "next/headers";
import { PageHeader } from "@/components/page-header";
import { getAllDrives } from "@/server/drive-data";
import { control, Journeys } from "../parts";
import { saveJourneyGap } from "./actions";

export default async function JourneysPage() {
  const jar = await cookies();
  const n = Number(jar.get("journey-gap")?.value);
  const gap = Number.isInteger(n) && n >= 1 && n <= 120 ? n : 15;
  const demo = jar.get("demo")?.value === "1";
  const drives = demo ? [] : await getAllDrives().catch(() => null);
  return <div className="grid gap-4">
    <PageHeader title="Journeys" sub="An outing can be several drives with short stops." />
    {demo ? <p>Journeys are hidden in Demo.</p> : <>
      <form className="flex flex-wrap items-end gap-2" action={saveJourneyGap}>
        <label className="grid gap-1 text-sm">Stop under (minutes)<input className="min-h-11 w-32 rounded-xl border bg-surface-1 px-3" type="number" name="gap" min="1" max="120" defaultValue={gap} required /></label>
        <button type="submit" className={control}>Apply</button>
      </form>
      {drives ? <Journeys drives={drives} gap={gap} /> : <p role="alert">The recorded drives are unavailable. Try again later.</p>}
    </>}
  </div>;
}
