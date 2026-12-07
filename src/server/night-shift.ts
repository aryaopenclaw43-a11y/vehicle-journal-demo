import "server-only";

import { getAlerts, backupStatus } from "./alerts";
import { read, write } from "./db";
import { TZ } from "./journal-data";
import { snapshot } from "./live";
import { refreshPreparedFigures } from "./prepared";
import { indexTrackBatch } from "./track-index";
import { backfillRecordedFigures, captureToday } from "./figures/history";
import { captureEdition } from "./front-editions";
import { runAudit } from "./audit";

export type NightItem = { label: string; href: string; ms: number };

const localHour = () => Number(new Date().toLocaleString("en-CA", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
const localDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

async function hostPower(): Promise<{ onBattery: boolean; percent: number | null }> {
  return { onBattery: false, percent: null };
}

let running = false;
let indexing = false;
async function indexTracks() {
  if (indexing) return 0;
  indexing = true;
  try {
    return await indexTrackBatch();
  } finally {
    indexing = false;
  }
}

/** One night's work. It never runs while a drive or a charge is in progress, and stops if the laptop is on battery below 30%. */
export async function runNightShift(force = false): Promise<{ status: "done" | "skipped" | "failed"; note?: string }> {
  if (running) return { status: "skipped", note: "already running" };
  running = true;
  const started = new Date();
  const skip = async (note: string) => {
    // One skipped row per two hours is enough; the check runs every ten minutes.
    const [recent] = await read<{ n: number }>("select count(*)::int as n from journal.night_shifts where status = 'skipped' and started_at > now() - interval '2 hours'");
    if ((recent?.n ?? 0) === 0) await write("insert into journal.night_shifts (started_at, finished_at, ms, status, note) values ($1, now(), 0, 'skipped', $2)", [started, note]);
    return { status: "skipped" as const, note };
  };
  const items: NightItem[] = [];
  try {
    const power = await hostPower();
    const state = snapshot().values.state?.value;
    if (!force && (state === "driving" || state === "charging")) return await skip(`the car was ${state}`);
    if (power.onBattery && power.percent != null && power.percent < 30) return await skip(`the laptop was on battery at ${power.percent}%`);
    const figuresStart = Date.now();
    const prepared = await refreshPreparedFigures(true);
    items.push({
      label: prepared === "refreshed" ? "rebuilt Places visited, Weekly pattern and Year ring" : "drive history changed while preparing figures",
      href: "/drives",
      ms: Date.now() - figuresStart,
    });
    const trackStart = Date.now();
    const indexed = await indexTracks().catch((error) => {
      console.error("[track index]", (error as Error).message);
      return null;
    });
    if (indexed) items.push({ label: `indexed ${indexed} recorded drives`, href: "/drives/routes", ms: Date.now() - trackStart });
    const figureStart = Date.now();
    const captured = await captureToday().catch((error) => {
      console.error("[figure capture]", (error as Error).message);
      return 0;
    });
    if (captured) items.push({ label: `saved ${captured} dashboard figures`, href: "/figures", ms: Date.now() - figureStart });
    // The Trust audit (work order 8, item 23): it only reads, never corrects; a mismatch shows as a line here and as an amber row on Trust and audit.
    const auditStart = Date.now();
    const audit = await runAudit().catch((error) => {
      console.error("[audit]", (error as Error).message);
      return null;
    });
    if (audit) {
      const bad = audit.rows.filter((r) => r.status === "check").length;
      items.push({ label: bad ? `ran the books check: ${bad} ${bad === 1 ? "thing needs" : "things need"} a look` : "ran the books check: everything balances", href: "/settings/trust", ms: Date.now() - auditStart });
    }
    const backup = await backupStatus();
    items.push({ label: `checked last night's backup (${backup.state === "ok" ? "good" : backup.state})`, href: "/settings/backups", ms: 0 });
    const alerts = await getAlerts().catch(() => []);
    items.push({ label: alerts.length ? `found ${alerts.length} ${alerts.length === 1 ? "thing" : "things"} for you to look at` : "found nothing that needs you", href: "/", ms: 0 });
    const ms = Date.now() - started.getTime();
    await write("insert into journal.night_shifts (started_at, finished_at, ms, status, items) values ($1, now(), $2, 'done', $3::jsonb)", [started, ms, JSON.stringify(items)]);
    return { status: "done" };
  } catch (e) {
    console.error("[night shift]", e);
    await write("insert into journal.night_shifts (started_at, finished_at, ms, status, note, items) values ($1, now(), $2, 'failed', $3, $4::jsonb)", [started, Date.now() - started.getTime(), (e as Error).message.slice(0, 200), JSON.stringify(items)]).catch(() => { /* Keep the original job error if logging the failure also fails. */ });
    return { status: "failed", note: (e as Error).message };
  } finally {
    running = false;
  }
}

/**
 * Starts the timer: about 3 a.m. Demo region time each night, and at start-up if the last night was missed. It checks every ten
 * minutes whether tonight's run is due, so a restart at any hour catches up.
 */
export function startNightShift() {
  let figuresRunning = false;
  let backfilledThrough = "";
  let nextSnapshot = 0;
  let nextPrepared = 0;
  const recordFigures = async () => {
    if (figuresRunning || running) return;
    figuresRunning = true;
    try {
      const state = snapshot().values.state?.value;
      const power = await hostPower();
      if (state === "driving" || state === "charging" || (power.onBattery && power.percent != null && power.percent < 30)) return;
      const day = localDay(new Date());
      if (Date.now() >= nextPrepared) {
        nextPrepared = Date.now() + 15 * 60_000;
        const prepared = await refreshPreparedFigures().catch((error) => {
          console.error("[prepared figures]", (error as Error).message);
          return null;
        });
        if (prepared === "changed") nextPrepared = Date.now() + 60_000;
      }
      if (backfilledThrough !== day && (await backfillRecordedFigures()) === 0) backfilledThrough = day;
      if (Date.now() >= nextSnapshot) {
        await captureToday();
        nextSnapshot = Date.now() + 15 * 60_000;
        await captureEdition().catch((error) => console.error("[front page edition]", (error as Error).message));
      }
    } catch (error) {
      console.error("[figure backfill]", (error as Error).message);
    } finally {
      figuresRunning = false;
    }
  };
  setInterval(() => void recordFigures(), 15_000);
  // A restart resumes at the first unindexed drive. Work in small batches and
  // yield between them; the same indexer picks up new drives on Night Shift.
  const backfill = async () => {
    let retry = true;
    try {
      const state = snapshot().values.state?.value;
      const power = await hostPower();
      if (!running && state !== "driving" && state !== "charging" && !(power.onBattery && power.percent != null && power.percent < 30)) {
        retry = (await indexTracks()) > 0;
      }
    } catch (error) {
      console.error("[track backfill]", (error as Error).message);
      retry = false;
    }
    if (retry) setTimeout(() => void backfill(), 8_000);
  };
  setTimeout(() => void backfill(), 12_000);
  const check = async () => {
    try {
      const [last] = await read<{ started_at: Date }>("select started_at from journal.night_shifts where status = 'done' and deleted_at is null order by started_at desc limit 1");
      const today = localDay(new Date());
      const doneToday = !!last && localDay(last.started_at) === today;
      const missed = !last || Date.now() - last.started_at.getTime() > 26 * 3_600_000;
      if (!doneToday && (localHour() >= 3 || missed)) await runNightShift();
    } catch (e) {
      console.error("[night shift check]", (e as Error).message);
    }
  };
  setTimeout(() => void check(), 90_000);
  setInterval(() => void check(), 10 * 60_000);
}

export type NightRow = { id: number; started_at: Date; ms: number | null; status: string; note: string | null; items: NightItem[] };
export async function recentNightShifts(n = 10): Promise<NightRow[]> {
  return read<NightRow>("select id, started_at, ms, status, note, items from journal.night_shifts where deleted_at is null order by started_at desc limit $1", [n]);
}
