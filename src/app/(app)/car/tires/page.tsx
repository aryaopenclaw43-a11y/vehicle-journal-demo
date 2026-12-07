import { cookies } from "next/headers";
import { getSavedTirePressures } from "@/server/home";
import { TirePressuresCard } from "../../_components/pressure-grid";
import type { Metadata } from "next";

import { InfoButton } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { today } from "@/server/journal-data";
import { getTires } from "@/server/ownership";

import { TiresView } from "./_view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tires" };

export default async function TiresPage() {
  const [sets, pressures, jar] = await Promise.all([getTires(), getSavedTirePressures().catch(() => null), cookies()]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tires"
        info={
          <InfoButton title="Tires">
            <p>Your tire sets, which one is on the car, when each went on and came off, and tread depth readings you measure by hand. Kilometres on a set come from the odometer you enter at each swap; if one is missing the figure stays blank rather than guessing.</p>
            <p>Efficiency by set is the median Wh/km of your drives of 3 km or more while the set was on, shown only after five such drives. Winter and summer differ for many reasons besides the tires, so treat it as a comparison, not a verdict.</p>
          </InfoButton>
        }
      />
      <TirePressuresCard saved={pressures} units={jar.get("units")?.value === "bar" ? "bar" : "psi"} />
      <TiresView sets={sets} today={today()} />
    </div>
  );
}
