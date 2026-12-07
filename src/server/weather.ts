import "server-only";

import { read } from "./db";

/** Average temperature over a time window, from stored hours. */
export async function averageTemps(windows: { from: Date; to: Date }[]) {
  if (!windows.length) return [];
  const rows = await read<{ i: number; t: number | null }>(
    `select w.i, avg(h.temp_c)::float as t
       from unnest($1::timestamptz[], $2::timestamptz[]) with ordinality as w(a, b, i)
       left join journal.weather_hourly h on h.at >= date_trunc('hour', w.a) and h.at <= w.b
      group by w.i order by w.i`,
    [windows.map((w) => w.from), windows.map((w) => w.to)],
  );
  return rows.map((r) => r.t);
}

export async function weatherNow() {
  const [r] = await read<{ temp: number; at: Date }>(
    "select temp_c::float as temp, at from journal.weather_hourly where at <= now() order by at desc limit 1",
  );
  const [low] = await read<{ low: number | null }>(
    "select min(temp_c)::float as low from journal.weather_hourly where at > now() and at < now() + interval '18 hours'",
  );
  return { temp: r?.temp ?? null, at: r?.at ?? null, lowNext18h: low?.low ?? null };
}
