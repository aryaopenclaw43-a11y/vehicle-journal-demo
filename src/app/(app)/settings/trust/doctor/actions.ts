"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { cleanPlaceName } from "@/lib/data-doctor";
import { read, writeTx } from "@/server/db";
import { sealUndo } from "@/server/undo-token";

type Result = { ok: boolean; message: string; undoId?: string };

const refresh = () => {
  revalidatePath("/", "layout");
  revalidatePath("/settings/trust/doctor");
};

/**
 * Confirms a name for the start and/or end of a drive TeslaMate could not name. Only a missing end can be named: a drive that already has a
 * place keeps TeslaMate's. Stored as a journal override; TeslaMate's tables are never written. The result carries an undo receipt.
 */
export async function nameDrivePlaces(driveId: number, startInput: string, endInput: string): Promise<Result> {
  if ((await cookies()).get("demo")?.value === "1") return { ok: false, message: "Data doctor is read-only in Demo." };
  if (!Number.isInteger(driveId) || driveId < 1) return { ok: false, message: "Unknown drive." };
  const start = startInput.trim() ? cleanPlaceName(startInput) : null;
  const end = endInput.trim() ? cleanPlaceName(endInput) : null;
  if ((startInput.trim() && !start) || (endInput.trim() && !end)) return { ok: false, message: "A place name is one line of up to 80 characters." };
  if (!start && !end) return { ok: false, message: "Type a name for at least one end of the drive." };
  const [drive] = await read<{ no_start: boolean; no_end: boolean }>(
    `select (start_address_id is null and start_geofence_id is null) as no_start, (end_address_id is null and end_geofence_id is null) as no_end
       from drives where id = $1`, [driveId],
  );
  if (!drive) return { ok: false, message: "That drive is no longer recorded." };
  if ((start && !drive.no_start) || (end && !drive.no_end)) return { ok: false, message: "TeslaMate already named that end of the drive." };
  try {
    const undoId = await writeTx(async (q) => {
      await q(
        `insert into journal.drive_place_overrides(drive_id, start_name, end_name) values ($1, $2, $3)
         on conflict (drive_id) do update set
           start_name = coalesce(excluded.start_name, journal.drive_place_overrides.start_name),
           end_name = coalesce(excluded.end_name, journal.drive_place_overrides.end_name)`,
        [driveId, start, end],
      );
      const [record] = await q<{ id: string }>(
        "select id::text from journal.activity_log where tbl = 'drive_place_overrides' and row_key = $1 and at = now() and xmin = pg_current_xact_id()::xid order by id desc limit 1",
        [String(driveId)],
      );
      return record ? sealUndo([record.id], true) : undefined;
    });
    refresh();
    return { ok: true, message: "Place named. It shows in your drives.", undoId };
  } catch (error) {
    console.error("[data doctor name]", error);
    return { ok: false, message: "Couldn't save that name." };
  }
}

/** Undoes a fix made earlier: the drive goes back to what TeslaMate recorded. */
export async function removeDriveFix(driveId: number): Promise<Result> {
  if ((await cookies()).get("demo")?.value === "1") return { ok: false, message: "Data doctor is read-only in Demo." };
  if (!Number.isInteger(driveId) || driveId < 1) return { ok: false, message: "Unknown drive." };
  try {
    const removed = await writeTx((q) => q("delete from journal.drive_place_overrides where drive_id = $1 returning 1", [driveId]));
    if (!removed.length) return { ok: false, message: "That fix is already gone." };
    refresh();
    return { ok: true, message: "Fix undone. The drive shows what TeslaMate recorded." };
  } catch (error) {
    console.error("[data doctor undo]", error);
    return { ok: false, message: "Couldn't undo that fix." };
  }
}
