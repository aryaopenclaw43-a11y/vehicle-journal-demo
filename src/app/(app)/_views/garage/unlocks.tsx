import { DiscreetPanel } from "@/components/kit/discreet-panel";
import { getStageDates } from "@/server/view-extras";

/** The Garage's stage list with the planned date each later stage arrives on (work order 7 Q1). Hidden in Privacy and Demo, like the paid-off figure it comes from. */
export async function GarageUnlocks() {
  const data = await getStageDates().catch(() => null);
  if (!data || !data.stages.length) return null;
  return (
    <DiscreetPanel>
      <section aria-label="When the garage stages arrive" className="mx-auto w-full max-w-3xl rounded-2xl border bg-surface-1 p-4">
        <h2 className="t-headline">When each stage arrives</h2>
        <p className="mt-1 text-sm text-text-2">
          {data.pct == null ? "The paid-off share is unavailable." : `${data.pct.toFixed(1)}% paid off.`} Dates follow the scheduled bank payments only, with no lump sums, so they are the latest a stage could arrive. Earned stages show no date because the Journal does not record the day a percentage was crossed.
        </p>
        <ol className="mt-2 grid gap-1 text-sm">
          {data.stages.map((s) => (
            <li key={s.id} className="flex flex-wrap justify-between gap-x-3">
              <span>{s.at}% · {s.label}</span>
              <span className="tabular-nums text-text-2">{s.state === "earned" ? "Earned" : s.date ? `by ${s.date}` : "after the plan ends"}</span>
            </li>
          ))}
        </ol>
      </section>
    </DiscreetPanel>
  );
}
