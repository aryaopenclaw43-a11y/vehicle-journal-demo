import "server-only";

import { read } from "./db";
import { TZ } from "./journal-data";
import { carId } from "./live";

// Docker on this PC stops now and then, and each stop leaves a hole in the data. Two sources show the holes:
//  - TeslaMate's saved positions: more than 30 minutes with no position while the car was NOT asleep or offline
//    (when the car sleeps or is out of reach there is nothing to record, so that is not a hole);
//  - the journal's own 15-minute snapshot log: more than 30 minutes with no snapshot at all.
export type DataGap = { start: Date; end: Date; minutes: number; source: "teslamate" | "journal" };

const MIN_GAP = "30 minutes";

export async function getDataGaps(days = 365): Promise<DataGap[]> {
  const since = new Date(Date.now() - days * 86_400_000);
  const [tm, jn] = await Promise.all([
    read<{ a: Date; b: Date; quiet: number }>(
      `with p as (select date, lag(date) over (order by date) as prev from positions where car_id = $1 and date > $2),
            g as (select prev, date from p where prev is not null and date - prev > interval '${MIN_GAP}')
       select g.prev as a, g.date as b,
              coalesce((select sum(extract(epoch from least(coalesce(s.end_date, g.date), g.date) - greatest(s.start_date, g.prev)))
                          from states s
                         where s.car_id = $1 and s.state in ('asleep', 'offline')
                           and s.start_date < g.date and coalesce(s.end_date, g.date) > g.prev), 0)::float as quiet
         from g order by g.prev desc`,
      [carId, since],
    ),
    read<{ a: Date; b: Date }>(
      `with s as (select at, lag(at) over (order by at) as prev from journal.vehicle_snapshots where at > $1)
       select prev as a, at as b from s where prev is not null and at - prev > interval '${MIN_GAP}' order by prev desc`,
      [since],
    ),
  ]);
  const out: DataGap[] = [];
  for (const g of tm) {
    const secs = (g.b.getTime() - g.a.getTime()) / 1000;
    if (g.quiet < secs * 0.5) out.push({ start: g.a, end: g.b, minutes: Math.round(secs / 60), source: "teslamate" });
  }
  for (const g of jn) out.push({ start: g.a, end: g.b, minutes: Math.round((g.b.getTime() - g.a.getTime()) / 60_000), source: "journal" });
  return out.sort((x, y) => y.start.getTime() - x.start.getTime());
}

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Every Demo region calendar day (YYYY-MM-DD) that a gap touches. */
export function gapDays(gaps: DataGap[]): Set<string> {
  const days = new Set<string>();
  for (const g of gaps) {
    const stop = g.end.getTime();
    // Step by 12 hours so no calendar day is skipped; cap a runaway gap at two years.
    for (let t = g.start.getTime(), n = 0; t <= stop + 12 * 3_600_000 && n < 1500; t += 12 * 3_600_000, n++) {
      if (t > stop) t = stop;
      days.add(dayKey.format(t));
      if (t === stop) break;
    }
  }
  return days;
}
