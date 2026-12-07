import "server-only";

import { cookies } from "next/headers";

import { read } from "@/server/db";
import { carId } from "@/server/live";
import { getSceneAppearance } from "@/server/scene-appearance";

import { roomClock } from "@/lib/demo-clock";

async function activeChargePoints() {
  const rows = await read<{ date: Date; kw: number }>(
    `select date, charger_power::float as kw
       from charges
      where charging_process_id = (
        select id from charging_processes
         where car_id = $1 and end_date is null
         order by start_date desc limit 1
      ) and charger_power is not null
      order by date desc limit 64`,
    [carId],
  );
  return rows.reverse().map(({ date, kw }) => ({ at: date.getTime(), kw }));
}

export async function getCabinDetails() {
  const cookie = await cookies();
  const [appearance, chargePoints] = await Promise.all([
    getSceneAppearance(cookie.get("scene")?.value).catch(() => null),
    activeChargePoints().catch(() => []),
  ]);
  return { code: appearance?.code ?? null, scene: appearance?.scene?.still.large ?? null, chargePoints, clock: roomClock() };
}

export type CabinDetails = Awaited<ReturnType<typeof getCabinDetails>>;
