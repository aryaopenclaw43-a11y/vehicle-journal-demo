import "server-only";

import type { HistoricalDate, HistoricalDateResult } from "@/lib/historical-date";

import { read } from "./db";
import { today, TZ } from "./journal-data";
import { carId } from "./live";

export async function findHistoricalDate(phrase: HistoricalDate): Promise<HistoricalDateResult> {
  if (phrase.kind === "snow") return { message: "The weather archive records temperature only. A snowy weekday can’t be verified." };

  if (phrase.kind === "coldest") {
    const now = today();
    const month = String(phrase.month).padStart(2, "0");
    const currentYear = Number(now.slice(0, 4));
    const year = phrase.year ?? (month > now.slice(5, 7) ? currentYear - 1 : currentYear);
    const start = `${year}-${month}-01`;
    const [value] = await read<{ day: string }>(
      `select ((at at time zone $2)::date)::text as day
         from journal.weather_hourly
        where source = 'archive' and at <= now()
          and at >= ($1::date::timestamp at time zone $2)
          and at < (($1::date + interval '1 month') at time zone $2)
        order by temp_c, at limit 1`,
      [start, TZ],
    );
    return value ?? { message: "No archived temperatures were found for that month." };
  }

  const [value] = await read<{ day: string; priorDay: string | null }>(
    `with first_at_target as (
       select date, id from positions
        where car_id = $1 and odometer >= $2 and date <= now() at time zone 'UTC'
        order by date, id limit 1
     )
     select (((hit.date at time zone 'UTC') at time zone $3)::date)::text as day,
            (((prior.date at time zone 'UTC') at time zone $3)::date)::text as "priorDay"
       from first_at_target hit
       left join lateral (
         select date from positions
          where car_id = $1 and odometer < $2 and (date, id) < (hit.date, hit.id)
          order by date desc, id desc limit 1
       ) prior on true`,
    [carId, phrase.km, TZ],
  );
  if (!value) return { message: "No saved odometer reading reaches that distance." };
  if (value.priorDay !== value.day) return { message: "The saved odometer readings do not establish the Demo region day this distance was reached." };
  return { day: value.day };
}
