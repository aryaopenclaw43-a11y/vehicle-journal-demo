import "server-only";

import { getAllDrives, getPlacesVisited, getWeeklyPattern, type PlaceStat } from "./drive-data";
import { read, write } from "./db";
import type { DriveItem } from "./drives";
import { today, TZ } from "./journal-data";
import { carId } from "./live";
import { getYearRing } from "./year-ring";

// The Night Shift prepares heavy figures ahead of time. Each prepared figure remembers the newest input it was made from;
// a page uses it only if nothing newer exists, and otherwise calculates live. So a prepared figure always equals the live one.

/**
 * The three figures depend on completed drives, their tags and arrival names, and the Demo region date.
 * Live position updates and charging sessions do not change these figures.
 */
export async function inputsFingerprint(): Promise<string> {
  const [r] = await read<{ fp: string }>(
    `select md5(json_build_array(
       (select md5(string_agg(json_build_array(d.id, d.start_date, d.distance, t.tag, p.latitude, p.longitude,
                coalesce(g.name, a.name, nullif(concat_ws(' ', a.house_number, a.road), ''), a.city))::text, ',' order by d.id))
          from drives d
          left join journal.drive_tags t on t.drive_id = d.id
          left join positions p on p.id = d.end_position_id
          left join addresses a on a.id = d.end_address_id
          left join geofences g on g.id = d.end_geofence_id
         where d.car_id = $1 and d.end_date is not null and d.distance >= 0.2
           and (d.start_date at time zone 'utc' at time zone $3)::date between '2000-01-01'::date and $2::date),
       (select jsonb_object_agg(key, value) from journal.settings
         where key in ('home_lat', 'home_lon', 'school_name', 'school_lat', 'school_lon', 'place_radius_m')),
       $2::text)::text) as fp`,
    [carId, today(), TZ],
  );
  return r?.fp ?? "";
}

type Def<T> = { live: (drives?: DriveItem[]) => Promise<T>; revive?: (v: unknown) => T };

const year = () => Number(today().slice(0, 4));
export const PREPARED = {
  "places-visited": {
    live: getPlacesVisited,
    revive: (v: unknown) => (v as (Omit<PlaceStat, "last"> & { last: string })[]).map((p) => ({ ...p, last: new Date(p.last) })),
  } as Def<PlaceStat[]>,
  "weekly-pattern": { live: getWeeklyPattern } as Def<Awaited<ReturnType<typeof getWeeklyPattern>>>,
  "year-ring": { live: (drives) => getYearRing(year(), drives) } as Def<Awaited<ReturnType<typeof getYearRing>>>,
} as const;
export type PreparedKey = keyof typeof PREPARED;

/** Refresh the complete set from one snapshot and publish it only when the inputs still match. */
export async function refreshPreparedFigures(force = false): Promise<"current" | "refreshed" | "changed"> {
  const keys = Object.keys(PREPARED) as PreparedKey[];
  const fp = await inputsFingerprint();
  if (!force) {
    const [row] = await read<{ count: number }>(
      "select count(*)::int as count from journal.prepared where key = any($1::text[]) and fingerprint = $2 and value is not null",
      [keys, fp],
    );
    if (row?.count === keys.length) return "current";
  }
  const drives = await getAllDrives(true);
  const values = await Promise.all(keys.map(async (key) => ({ key, value: await PREPARED[key].live(drives) })));
  if (fp !== await inputsFingerprint()) return "changed";
  await write(
    `insert into journal.prepared (key, value, inputs_latest, computed_at, fingerprint)
     select key, value, now(), now(), $2 from jsonb_to_recordset($1::jsonb) as figures(key text, value jsonb)
     on conflict (key) do update set value = excluded.value, inputs_latest = now(), computed_at = now(), fingerprint = excluded.fingerprint`,
    [JSON.stringify(values), fp],
  );
  return "refreshed";
}

/** The prepared figure when it is current, else the live calculation. Never fails because of the Night Shift. */
export async function figure<K extends PreparedKey>(key: K): Promise<Awaited<ReturnType<(typeof PREPARED)[K]["live"]>>> {
  const def = PREPARED[key] as Def<never>;
  try {
    const [row, fp] = await Promise.all([read<{ value: unknown; fingerprint: string | null }>("select value, fingerprint from journal.prepared where key = $1", [key]), inputsFingerprint()]);
    if (row[0] && row[0].fingerprint === fp && row[0].value != null) {
      return (def.revive ? def.revive(row[0].value) : row[0].value) as never;
    }
  } catch {
    // fall through to the live figure
  }
  return (await def.live()) as never;
}

const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) : x));

/** For the robot checker: each prepared figure against its live version. Missing or stale ones are reported, not failed. */
export async function verifyPrepared() {
  const fp = await inputsFingerprint();
  let drives: DriveItem[] | undefined;
  const out: { key: string; state: "equal" | "different" | "stale" | "missing" }[] = [];
  for (const key of Object.keys(PREPARED) as PreparedKey[]) {
    const [row] = await read<{ value: unknown; fingerprint: string | null }>("select value, fingerprint from journal.prepared where key = $1", [key]);
    if (!row) {
      out.push({ key, state: "missing" });
      continue;
    }
    if (row.fingerprint !== fp) {
      out.push({ key, state: "stale" });
      continue;
    }
    // jsonb does not keep key order, so compare with the keys sorted on both sides.
    drives ??= await getAllDrives(true);
    const live = canon(JSON.parse(JSON.stringify(await PREPARED[key].live(drives))));
    out.push({ key, state: live === canon(row.value) ? "equal" : "different" });
  }
  return out;
}
