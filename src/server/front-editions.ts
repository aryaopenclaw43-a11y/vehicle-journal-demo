import "server-only";

import { composeFront, type Front } from "@/app/(app)/_views/front-page/compose";
import { num } from "@/lib/car";
import { publicationWindow } from "@/lib/front-archive";
import { skyFor } from "@/lib/scenes";
import { read, write } from "./db";
import { getRecords } from "./drive-data";
import { getDailyForecast } from "./home";
import { snapshot } from "./live";
import { getCarSnapshot } from "./snapshot";

type Edition = Front["edition"];
export type EditionKey = { day: string; edition: Edition };
export type StoredEdition = EditionKey & { captured: string; original: Front; discreet: Front };

export async function listEditions() {
  return read<EditionKey>("select day::text, edition from journal.front_editions order by day desc, captured_at desc limit 120");
}

export async function readEdition(day: string, edition: Edition, demo: boolean) {
  const [row] = await read<StoredEdition>(`
    select day::text, edition, captured_at::text as captured,
      case when $3 then discreet else original end as original, discreet
    from journal.front_editions where day = $1::date and edition = $2`, [day, edition, demo]);
  return row ?? null;
}

/** Archive the first successfully published composition for each edition. A later retry cannot replace it. */
export async function captureEdition(at = new Date()) {
  const issue = publicationWindow(at);
  if (!issue) return false;
  const [existing] = await read<{ exists: boolean }>("select exists(select 1 from journal.front_editions where day = $1::date and edition = $2)", [issue.day, issue.edition]);
  if (existing?.exists) return false;
  const [car, forecast, records] = await Promise.all([
    getCarSnapshot(), getDailyForecast().catch(() => null), getRecords().catch(() => []),
  ]);
  const live = snapshot().values;
  const record = records.find((row) => row.label === "Most km in a day" && row.day === issue.day);
  const common = {
    snapshot: car, hour: issue.hour, day: issue.day, sky: forecast?.code == null ? "cloud" as const : skyFor(forecast.code),
    outside: num(live.outside_temp?.value) ?? car.saved.outside,
    battery: num(live.battery_level?.value) ?? car.saved.battery,
    range: num(live.rated_battery_range_km?.value) ?? car.saved.range,
    charging: live.state?.value === "charging", driving: live.state?.value === "driving", distanceRecord: record?.value ?? null,
  };
  const rows = await write(`insert into journal.front_editions (day, edition, captured_at, original, discreet)
    values ($1::date, $2, $3, $4::jsonb, $5::jsonb) on conflict (day, edition) do nothing returning edition`,
  [issue.day, issue.edition, at, JSON.stringify(composeFront({ ...common, hide: false, discreet: false })),
    JSON.stringify(composeFront({ ...common, hide: true, discreet: true }))]);
  return rows.length > 0;
}
