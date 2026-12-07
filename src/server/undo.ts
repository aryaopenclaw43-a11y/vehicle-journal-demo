import "server-only";

import { cookies } from "next/headers";

import { writeTx } from "./db";
import { UNDOABLE } from "./undo-receipt";
import { openUndo } from "./undo-token";

// S3: every edit or delete made through the dashboard can be undone for a short time. The change was already copied
// into journal.activity_log by a database trigger (old and new row). Here we remember which log rows belong to the
// action that just ran (in a short-lived cookie the page reads when it shows its toast), and undo them on request.

export { UNDOABLE } from "./undo-receipt";

const WINDOW_MS = 15 * 60_000;
const ENTRY_TABLES = new Set(["uber_earnings", "expenses", "home_energy", "charge_costs", "place_prices", "price_history", "drive_place_overrides"]);

/** Restores the rows named by the ids, newest change first. Returns how many were put back. */
export async function undoChanges(token: string, receipt = false): Promise<number> {
  const ids = openUndo(token, receipt).map(Number);
  const clean = [...new Set(ids.filter((n) => Number.isSafeInteger(n) && n > 0))].sort((a, b) => b - a);
  if (!clean.length) return 0;
  let done = 0;
  await writeTx(async (q) => {
    for (const id of clean) {
      const [row] = await q<{ tbl: string; op: string; row_key: string; old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; at: Date; undone_at: Date | null }>(
        "select tbl, op, row_key, old_data, new_data, at, undone_at from journal.activity_log where id = $1 for update",
        [id],
      );
      if (!row || row.undone_at || !Object.hasOwn(UNDOABLE, row.tbl)) continue;
      if (receipt && !ENTRY_TABLES.has(row.tbl)) continue;
      if (Date.now() - new Date(row.at).getTime() > WINDOW_MS) continue;
      const pk = UNDOABLE[row.tbl];
      const t = `journal.${row.tbl}`;
      if (row.op === "INSERT") {
        if (!receipt) continue;
        const removed = await q(
          `delete from ${t} x where x."${pk}"::text = $1 and to_jsonb(x) = $2::jsonb returning 1`,
          [row.row_key, JSON.stringify(row.new_data)],
        );
        if (!removed.length) continue;
        await q("update journal.activity_log set undone_at = now() where id = $1", [id]);
        done++;
        continue;
      }
      if (!row.old_data) continue;
      // Column names come from the database's own catalogue, never from the request.
      const cols = (await q<{ column_name: string }>("select column_name from information_schema.columns where table_schema = 'journal' and table_name = $1", [row.tbl])).map((c) => c.column_name);
      const json = JSON.stringify(row.old_data);
      if (row.op === "DELETE") {
        const restored = await q(`insert into ${t} select * from jsonb_populate_record(null::${t}, $1::jsonb) on conflict do nothing returning 1`, [json]);
        if (!restored.length) continue;
      } else {
        const set = cols.filter((c) => c !== pk).map((c) => `"${c}" = r."${c}"`).join(", ");
        const restored = await q(`update ${t} x set ${set} from jsonb_populate_record(null::${t}, $1::jsonb) r where x."${pk}"::text = $2 and to_jsonb(x) = $3::jsonb returning 1`, [json, row.row_key, JSON.stringify(row.new_data)]);
        if (!restored.length) continue;
      }
      await q("update journal.activity_log set undone_at = now() where id = $1", [id]);
      done++;
    }
  });
  try {
    (await cookies()).delete("undo");
  } catch {
    /* not in a request */
  }
  return done;
}
