import "server-only";

import { read } from "./db";
import { carId } from "./live";

export type SourceTimes = { position: string | null; drive: string | null; charge: string | null; entry: string | null; weather: string | null };

/** The newest timestamp of each source the Home cards read from, as ISO text (null when a source is empty). */
export async function getSourceTimes(): Promise<SourceTimes> {
  const [row] = await read<{ position: Date | null; drive: Date | null; charge: Date | null; entry: Date | null; weather: Date | null }>(
    `select (select max(date) from positions where car_id = $1) as position,
            (select max(coalesce(end_date, start_date)) from drives where car_id = $1) as drive,
            (select max(coalesce(end_date, start_date)) from charging_processes where car_id = $1) as charge,
            (select max(created_at) from journal.uber_earnings) as entry,
            (select max(fetched_at) from journal.weather_hourly) as weather`,
    [carId],
  );
  const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
  return { position: iso(row?.position), drive: iso(row?.drive), charge: iso(row?.charge), entry: iso(row?.entry), weather: iso(row?.weather) };
}

export const newest = (...times: (string | null)[]) => times.filter((t): t is string => !!t).sort().at(-1) ?? null;
