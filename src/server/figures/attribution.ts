import "server-only";

import { describeCauses, type EventCounts, eventKinds, settingGroupsFor } from "@/lib/figure-causes";
import { FIELDS, SETTING_GROUPS } from "@/lib/settings-schema";

import { read } from "../db";
import { carId } from "../live";

/** Recorded events since an earlier reading that could explain a figure's move. Returns sentences; empty means nothing was found. */
export async function possibleCauses(figureId: string, since: Date): Promise<string[]> {
  const kinds = eventKinds(figureId);
  if (!kinds.length) return [];
  const counts: EventCounts = { drives: { n: 0, km: 0 }, charges: { n: 0, kwh: 0 }, earnings: { n: 0, amount: 0 }, expenses: { n: 0, amount: 0 }, settings: [] };
  await Promise.all(kinds.map(async (kind) => {
    if (kind === "drives") {
      const [r] = await read<{ n: number; km: number }>("select count(*)::int as n, coalesce(sum(distance), 0)::float as km from drives where car_id = $1 and end_date > $2", [carId, since]);
      if (r) counts.drives = r;
    } else if (kind === "charges") {
      const [r] = await read<{ n: number; kwh: number }>("select count(*)::int as n, coalesce(sum(coalesce(charge_energy_used, charge_energy_added, 0)), 0)::float as kwh from charging_processes where car_id = $1 and end_date > $2", [carId, since]);
      if (r) counts.charges = r;
    } else if (kind === "earnings") {
      const [r] = await read<{ n: number; amount: number }>("select count(*)::int as n, coalesce(sum(amount + tips), 0)::float as amount from journal.uber_earnings where created_at > $1", [since]);
      if (r) counts.earnings = r;
    } else if (kind === "expenses") {
      const [r] = await read<{ n: number; amount: number }>("select count(*)::int as n, coalesce(sum(amount), 0)::float as amount from journal.expenses where created_at > $1", [since]);
      if (r) counts.expenses = r;
    } else {
      const keys = SETTING_GROUPS.filter((g) => settingGroupsFor(figureId).includes(g.id)).flatMap((g) => g.fields.map((f) => f.key));
      const rows = await read<{ key: string }>("select key from journal.settings where updated_at > $1 and key = any($2::text[]) order by key", [since, keys]);
      counts.settings = rows.map((row) => FIELDS.get(row.key)?.label ?? row.key);
    }
  }));
  return describeCauses(kinds, counts);
}
