import "server-only";

import { ledgerWeek } from "@/lib/ledger";
import { offsetDay, validDay } from "@/lib/timeline";
import { read, write } from "./db";
import { today } from "./journal-data";

export function reviewWeek(day?: string) {
  const now = today();
  const week = ledgerWeek(typeof day === "string" && validDay(day) && day <= now ? day : now);
  return offsetDay(week, 6) <= now ? week : offsetDay(week, -7);
}

export async function closedWeeks() {
  return read<{ week: string; closed: Date }>("select week_start::text as week, closed_at as closed from journal.week_closures");
}

export async function setWeekClosed(week: string, closed: boolean) {
  if (!validDay(week) || ledgerWeek(week) !== week || offsetDay(week, 6) > today())
    throw new Error("Choose a week with a Sunday that has arrived.");
  if (closed) await write("insert into journal.week_closures (week_start) values ($1::date) on conflict do nothing", [week]);
  else await write("delete from journal.week_closures where week_start = $1::date", [week]);
}
