import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { getGuardian } from "@/server/guardian";
import { TZ } from "@/server/journal-data";

import { GuardianView, type Item } from "./_view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Guardian" };

const when = (iso: string) => new Date(iso).toLocaleString("en-CA", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const sample = (): Item[] => {
  const day = "2026-11-14";
  const pts = (a: number, drop: number) => Array.from({ length: 10 }, (_, i) => Math.round((a - 0.4 * i - (drop ? drop * i : 0)) * 10) / 10);
  return [
    { notice: { id: "sample-tires", kind: "tires", level: "warn", title: "Rear left tire may be leaking slowly", detail: "Against the other three tires it has sunk about 1.6 psi over 10 days (0.2 psi a day). Check it with a gauge when the tires are cold; a nail or a leaking valve is the usual cause.", sure: "high", basis: "Example only: invented numbers to show the layout. Real notices say what they were based on.", chart: [{ name: "Front left", points: pts(42.2, 0) }, { name: "Front right", points: pts(42.3, 0) }, { name: "Rear left", points: pts(42.1, 0.18) }, { name: "Rear right", points: pts(42.2, 0) }], day }, first: "2026-11-14T15:00:00Z", firstLabel: "Sat, Nov 14, 9:00 a.m.", dismissed: false },
    { notice: { id: "sample-drain", kind: "drain", level: "info", title: "More battery lost overnight than usual", detail: "The night of 2026-11-14 the battery fell 9 points over 10 hours. Your usual for -10 to -5 °C would be about 2.0.", sure: "medium", basis: "Example only: invented numbers to show the layout.", day }, first: "2026-11-14T15:00:00Z", firstLabel: "Sat, Nov 14, 9:00 a.m.", dismissed: false },
  ];
};

export default async function GuardianPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  const showSample = (await searchParams).preview === "notices";
  const g = await getGuardian();
  const row = (r: (typeof g.active)[number]) => ({ ...r, firstLabel: when(r.first) });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Guardian"
        info={
          <InfoButton title="Guardian">
            <p>Quiet notices when the car drifts from its own normal. Each compares the car with its own history, needs a minimum amount of data, says how sure it is and what it was based on, and can be dismissed or muted. A new notice shows once in Needs attention on Home, then stays here.</p>
            <p>Nothing here is a diagnosis. These are things worth a look. The page never contacts Tesla or any outside service.</p>
          </InfoButton>
        }
      />
      <GuardianView sample={showSample}
        active={showSample ? sample() : g.active.map(row)} earlier={g.earlier.map(row)} coverage={g.coverage} enabled={g.enabled} />
    </div>
  );
}
