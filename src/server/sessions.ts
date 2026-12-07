import "server-only";

import { read, write, writeTx } from "./db";
import { getSettings, type Settings, sNum, sStr, TZ, sBool } from "./journal-data";
import { carId } from "./live";
import { placeFinder } from "./place-finder";

export { placeFinder } from "./place-finder";

// Drives grouped into sessions: a session ends once the car has been parked for 60 minutes.
// Tags live per drive in journal.drive_tags; tagging a session tags all of its drives.

export type Tag = "uber" | "family" | "personal";

type DriveRow = {
  id: number;
  start: Date;
  end: Date;
  km: number;
  minutes: number;
  slat: number | null;
  slon: number | null;
  elat: number | null;
  elon: number | null;
  splace: string | null;
  eplace: string | null;
};

const MIN_KM = 0.2; // shorter "drives" are parking-lot shuffles; ignored

async function loadDrives(): Promise<DriveRow[]> {
  return read<DriveRow>(
    `select d.id, d.start_date as start, d.end_date as end, d.distance::float as km, coalesce(d.duration_min, 0) as minutes,
            sp.latitude::float as slat, sp.longitude::float as slon, ep.latitude::float as elat, ep.longitude::float as elon,
            coalesce(sg.name, sa.name, nullif(concat_ws(' ', sa.house_number, sa.road), '')) as splace,
            coalesce(eg.name, ea.name, nullif(concat_ws(' ', ea.house_number, ea.road), '')) as eplace
       from drives d
       left join positions sp on sp.id = d.start_position_id
       left join positions ep on ep.id = d.end_position_id
       left join addresses sa on sa.id = d.start_address_id
       left join addresses ea on ea.id = d.end_address_id
       left join geofences sg on sg.id = d.start_geofence_id
       left join geofences eg on eg.id = d.end_geofence_id
      where d.car_id = $1 and d.end_date is not null and d.distance >= $2
      order by d.start_date`,
    [carId, MIN_KM],
  );
}

const localTime = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const isWeekday = (d: Date) => {
  const wd = d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" });
  return wd !== "Sat" && wd !== "Sun";
};
const timeWindow = (s: Settings, key: string, fallback: [string, string]): [string, string] => {
  const v = s[key];
  return Array.isArray(v) && v.length === 2 && typeof v[0] === "string" && typeof v[1] === "string" ? [v[0], v[1]] : fallback;
};

let lastRebuild = 0;
let pendingRebuild: Promise<{ sessions: number; schoolRuns: number }> | undefined;

/** Regroups all drives into sessions and auto-tags school runs as Family. Never touches manual tags. */
export async function rebuildSessions() {
  // A rebuild requested after a settings edit must load its inputs after any earlier run finishes.
  const next = (pendingRebuild ?? Promise.resolve()).catch(() => { /* A failed rebuild must leave the queue usable. */ }).then(runRebuild);
  pendingRebuild = next;
  try {
    return await next;
  } finally {
    if (pendingRebuild === next) pendingRebuild = undefined;
  }
}

async function runRebuild() {
  const [settings, drives] = await Promise.all([getSettings(), loadDrives()]);
  const gapMs = (sNum(settings, "session_gap_minutes", 60) ?? 60) * 60_000;
  const place = placeFinder(settings);
  const school = sStr(settings, "school_name", "School");
  const morning = timeWindow(settings, "school_morning", ["06:30", "10:00"]);
  const afternoon = timeWindow(settings, "school_afternoon", ["13:00", "17:30"]);

  // 1. Group
  const sessions: DriveRow[][] = [];
  for (const d of drives) {
    const cur = sessions[sessions.length - 1];
    const prev = cur?.[cur.length - 1];
    if (prev && d.start.getTime() - prev.end.getTime() < gapMs) cur.push(d);
    else sessions.push([d]);
  }

  // 2. School runs
  const family: number[] = [];
  const autoTag = sBool(settings, "school_auto_tag", true);
  for (const d of autoTag ? drives : []) {
    if (!isWeekday(d.start)) continue;
    const t = localTime(d.start);
    const from = place(d.slat, d.slon);
    const to = place(d.elat, d.elon);
    const toSchool = from === "Home" && to === school && t >= morning[0] && t <= morning[1];
    const fromSchool = from === school && to === "Home" && t >= afternoon[0] && t <= afternoon[1];
    if (toSchool || fromSchool) family.push(d.id);
  }

  await writeTx(async (q) => {
    await q("delete from journal.sessions");
    for (const s of sessions) {
      const first = s[0];
      const last = s[s.length - 1];
      await q(
        `insert into journal.sessions (id, start_date, end_date, drive_ids, km, minutes, start_place, end_place)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          first.id,
          first.start,
          last.end,
          s.map((d) => d.id),
          s.reduce((a, d) => a + d.km, 0),
          s.reduce((a, d) => a + d.minutes, 0),
          place(first.slat, first.slon) ?? first.splace,
          place(last.elat, last.elon) ?? last.eplace,
        ],
      );
    }
    // Automatic tags are redone from the current rules each time (school, times, places can change).
    await q("delete from journal.drive_tags where source = 'auto'");
    if (family.length) {
      // "do nothing" keeps every tag you set by hand.
      await q(
        `insert into journal.drive_tags (drive_id, tag, source)
         select unnest($1::int[]), 'family', 'auto'
         on conflict (drive_id) do nothing`,
        [family],
      );
    }
  });
  // Owner-made tag rules (item 32) run after the school runs and never overwrite a tag that is already there.
  try {
    const { applyTagRules } = await import("./tag-rules");
    await applyTagRules();
  } catch (e) {
    console.error("[sessions] tag rules:", (e as Error).message);
  }
  lastRebuild = Date.now();
  return { sessions: sessions.length, schoolRuns: family.length };
}

/** Rebuilds if the cache is older than `maxAgeMs`. Pages call this so they never show stale sessions. */
export async function ensureSessions(maxAgeMs = 2 * 60_000) {
  if (Date.now() - lastRebuild > maxAgeMs) await (pendingRebuild ?? rebuildSessions());
}

export type SessionRow = {
  id: number;
  start: Date;
  end: Date;
  km: number;
  minutes: number;
  startPlace: string | null;
  endPlace: string | null;
  driveIds: number[];
  tags: (Tag | null)[];
  sources: (string | null)[];
};

export function sessionTag(s: SessionRow, uberStart: string): { tag: Tag | "mixed" | null; auto: boolean; implied: boolean } {
  const set = new Set(s.tags.filter(Boolean));
  if (set.size === 0) {
    const day = s.start.toLocaleDateString("en-CA", { timeZone: TZ });
    // Before Uber started, untagged drives count as personal.
    return day < uberStart ? { tag: "personal", auto: false, implied: true } : { tag: null, auto: false, implied: false };
  }
  if (set.size > 1 || s.tags.some((t) => t == null)) return { tag: "mixed", auto: false, implied: false };
  return { tag: [...set][0] as Tag, auto: s.sources.every((x) => x === "auto"), implied: false };
}

/** Sessions that start on or after a local (Demo region) date, newest first. */
export async function getSessions(fromDay: string): Promise<SessionRow[]> {
  return read<SessionRow>(
    `select s.id, s.start_date as start, s.end_date as end, s.km::float as km, s.minutes,
            s.start_place as "startPlace", s.end_place as "endPlace", s.drive_ids as "driveIds",
            array(select t.tag from unnest(s.drive_ids) with ordinality u(id, n) left join journal.drive_tags t on t.drive_id = u.id order by u.n) as tags,
            array(select t.source from unnest(s.drive_ids) with ordinality u(id, n) left join journal.drive_tags t on t.drive_id = u.id order by u.n) as sources
       from journal.sessions s
      where (s.start_date at time zone $2)::date >= $1::date
      order by s.start_date desc`,
    [fromDay, TZ],
  );
}

/** Untagged sessions since Uber started that ended more than 2 hours ago. */
export async function countUntagged(uberStart: string) {
  const [r] = await read<{ n: number }>(
    `select count(*)::int as n from journal.sessions s
      where (s.start_date at time zone $2)::date >= $1::date
        and s.end_date < now() - interval '2 hours'
        and exists (select 1 from unnest(s.drive_ids) u(id) left join journal.drive_tags t on t.drive_id = u.id where t.drive_id is null)`,
    [uberStart, TZ],
  );
  return r?.n ?? 0;
}

/** One tap: tag every drive in a session. "clear" removes manual and auto tags. */
export async function tagSession(sessionId: number, tag: Tag | "clear") {
  const [s] = await read<{ drive_ids: number[] }>("select drive_ids from journal.sessions where id = $1", [sessionId]);
  if (!s) throw new Error("Session not found");
  if (tag === "clear") {
    await write("delete from journal.drive_tags where drive_id = any($1::int[])", [s.drive_ids]);
  } else {
    await write(
      `insert into journal.drive_tags (drive_id, tag, source)
       select unnest($1::int[]), $2, 'manual'
       on conflict (drive_id) do update set tag = excluded.tag, source = 'manual', updated_at = now()`,
      [s.drive_ids, tag],
    );
  }
}
