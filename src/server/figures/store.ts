import "server-only";

import { read } from "../db";

export type FigureValue = string | number | null;

export type Point = {
  figure_id: string;
  day: string;
  value: Exclude<FigureValue, null>;
  captured_at: Date;
  source: "snapshot" | "recorded";
};

export async function storedValue(id: string, day: string): Promise<FigureValue> {
  const [row] = await read<Pick<Point, "value">>("select value from journal.figure_history where figure_id = $1 and day = $2", [id, day]);
  return row?.value ?? null;
}

export function figureSeries(id: string) {
  return read<Point>(
    `select figure_id, day::text, value, captured_at, source
       from (select * from journal.figure_history where figure_id = $1 order by day desc limit 370) recent
       order by day`, [id],
  );
}

export async function figureSparklines(today: string) {
  // Fixed two-week slots preserve recording gaps in each sparkline.
  const rows = await read<{ id: string; slot: number; value: number }>(
    `select figure_id as id, day - ($1::date - 13) as slot, value::float as value
     from journal.figure_history
     where day between $1::date - 13 and $1::date and jsonb_typeof(value) = 'number'`,
    [today],
  );
  const lines = new Map<string, (number | null)[]>();
  for (const { id, slot, value } of rows) {
    const slots = lines.get(id) ?? Array<number | null>(14).fill(null);
    if (Number.isFinite(value)) slots[slot] = value;
    lines.set(id, slots);
  }
  return lines;
}
