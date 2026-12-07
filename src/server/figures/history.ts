import "server-only";

import { read, writeTx } from "../db";
import { today, TZ } from "../journal-data";
import { carId } from "../live";
import { currentFigures, reconstructedFigures } from "./registry";
import type { Point } from "./store";

export { figureSeries } from "./store";

const insert = `insert into journal.figure_history(figure_id, day, value, captured_at, source)
  select figure_id, day, value, captured_at, source
  from jsonb_to_recordset($1) as p(figure_id text, day date, value jsonb, captured_at timestamptz, source text)`;

export async function captureToday() {
  const at = new Date();
  const day = at.toLocaleDateString("en-CA", { timeZone: TZ });
  const rows = (await currentFigures()).flatMap(({ id, value }) =>
    value == null || (typeof value === "number" && !Number.isFinite(value)) ? [] : [
      { figure_id: id, day, value, captured_at: at, source: "snapshot" },
    ]);
  if (day !== today() || !rows.length) return 0;
  await writeTx(async (q) => {
    await q(`${insert} on conflict (figure_id, day) do update
      set value = excluded.value, captured_at = excluded.captured_at, source = excluded.source
      where journal.figure_history.captured_at <= excluded.captured_at`, [JSON.stringify(rows)]);
  });
  return rows.length;
}

export async function backfillRecordedFigures() {
  const days = await read<{ day: string }>(
    `select d::date::text as day
      from generate_series(
        coalesce((select last_day + 1 from journal.figure_history_cursor where job = 'recorded-v1'),
          (select (min(date) at time zone 'UTC' at time zone $2)::date from positions where car_id = $1)),
        $3::date - 1, interval '1 day') d order by d limit 5`, [carId, TZ, today()],
  );
  if (!days.length) return 0;
  const rows: Point[] = [];
  for (const { day } of days) {
    const values = await reconstructedFigures(day);
    for (const [id, value] of Object.entries(values)) {
      if (value != null && Number.isFinite(value)) rows.push({ figure_id: id, day, value, captured_at: new Date(), source: "recorded" });
    }
  }
  await writeTx(async (q) => {
    await q(`${insert} on conflict (figure_id, day) do nothing`, [JSON.stringify(rows)]);
    await q(`insert into journal.figure_history_cursor(job, last_day) values ('recorded-v1', $1)
      on conflict (job) do update set last_day = greatest(journal.figure_history_cursor.last_day, excluded.last_day)`, [days.at(-1)?.day]);
  });
  return days.length;
}
