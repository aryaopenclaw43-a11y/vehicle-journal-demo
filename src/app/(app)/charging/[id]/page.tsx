import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { InfoButton, Stat } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { money } from "@/lib/format";
import { getSessionDetail } from "@/server/charging-extra";
import { TZ } from "@/server/journal-data";

import { WorkspacePanel } from "../../_components/workspace-panel";
import { Curve } from "./_curve";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charging session" };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const s = await getSessionDetail(id);
  if (!s) notFound();
  const when = s.start.toLocaleString("en-CA", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: TZ });
  const dur = s.minutes < 60 ? `${s.minutes} min` : `${Math.floor(s.minutes / 60)} h ${String(s.minutes % 60).padStart(2, "0")} min`;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Charging session" sub={<>{when}{s.place && <span data-private> · {s.place.split(",")[0]}</span>}</>} />
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <Stat label="Battery" value={`${s.startPct}→${s.endPct}`} unit="%" note={dur} />
        <Stat label="Energy from the wall" value={s.used == null ? "–" : s.used.toFixed(1)} unit={s.used == null ? undefined : "kWh"} note={s.added == null ? undefined : `${s.added.toFixed(1)} kWh added to the battery`} />
        <Stat
          label="Efficiency"
          value={s.efficiency == null ? "–" : `${(s.efficiency * 100).toFixed(0)}`}
          unit={s.efficiency == null ? undefined : "%"}
          note={s.efficiency == null ? "not recorded for this session" : "added ÷ from the wall"}
          info={
            <InfoButton
              title="Session efficiency"
              math={s.efficiency == null || s.added == null || s.used == null ? undefined : [{ label: "Added to the battery", value: `${s.added.toFixed(2)} kWh` }, { op: "÷", label: "From the wall", value: `${s.used.toFixed(2)} kWh` }, { op: "=", label: "Efficiency", value: `${(s.efficiency * 100).toFixed(1)}%` }]}
            >
              <p>How much of the energy taken from the charger ended up in the battery. The rest is lost as heat in the charger and the car, and more of it is lost in the cold or at slow speeds. Hidden when either number is missing.</p>
            </InfoButton>
          }
        />
        <Stat label="Cost" value={money(s.cost, true)} note={s.costSource} />
      </div>
      <WorkspacePanel key={id} id="charging-curve" title="Charging curve">
        <div className="grid gap-3 p-4">
          <p className="text-sm text-text-2">{s.maxKw != null ? `Peak power ${Math.round(s.maxKw)} kW · ` : ""}Power and battery level at recorded moments in this session.</p>
          <Curve points={s.points} />
        </div>
      </WorkspacePanel>
    </div>
  );
}
