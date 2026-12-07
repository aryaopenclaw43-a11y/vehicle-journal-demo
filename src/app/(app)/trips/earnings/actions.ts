"use server";

import { revalidatePath } from "next/cache";

import { write } from "@/server/db";
import { commitImport, type ImportRow, importStatus, tagShiftDrives } from "@/server/uber";

export type Result = { ok: boolean; message: string };
export type FormState = Result | null;
const refresh = () => revalidatePath("/", "layout");

export async function startShift(): Promise<Result> {
  try {
    await write("insert into journal.shifts (started_at) values (now())");
    refresh();
    return { ok: true, message: "Shift started" };
  } catch (e) {
    // The table allows one open shift at a time.
    console.error("[shift start]", e);
    return { ok: false, message: "A shift is already running." };
  }
}

export async function endShift(): Promise<Result> {
  try {
    await write("update journal.shifts set ended_at = now() where ended_at is null");
    await tagShiftDrives().catch(() => { /* The saved edit survives a failure in the follow-up refresh. */ });
    refresh();
    return { ok: true, message: "Shift ended. Drives in it are tagged Uber." };
  } catch (e) {
    console.error("[shift end]", e);
    return { ok: false, message: "Couldn't end the shift." };
  }
}

/** Item 45: the km the owner marks as paid on a shift. */
export async function savePaidKm(_: FormState, form: FormData): Promise<FormState> {
  const id = Number(form.get("id"));
  const raw = String(form.get("paid_km") ?? "").replace(/[,\s]/g, "");
  const km = raw === "" ? null : Number(raw);
  if (!Number.isInteger(id)) return { ok: false, message: "Unknown shift." };
  if (km != null && (!Number.isFinite(km) || km < 0 || km > 3000)) return { ok: false, message: "Enter km from 0 to 3,000." };
  try {
    await write("update journal.shifts set paid_km = $2 where id = $1", [id, km]);
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[paid km]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteShift(id: number): Promise<Result> {
  try {
    await write("delete from journal.shifts where id = $1", [id]);
    refresh();
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[shift delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

const clean = (rows: ImportRow[]) => rows.slice(0, 5000).filter((r) => typeof r.date === "string" && Number.isFinite(r.amount) && Number.isFinite(r.tips)).map((r) => ({ date: r.date, amount: r.amount, tips: r.tips, key: String(r.key ?? "").slice(0, 200) }));

/** Item 47, step 1: which rows of the file are new and which were imported before. Nothing is saved. */
export async function previewImport(rows: ImportRow[]) {
  const st = await importStatus(clean(rows));
  return { total: st.length, fresh: st.filter((r) => !r.duplicate).length, duplicates: st.filter((r) => r.duplicate).length };
}

/** Item 47, step 2: save the new rows. Rows imported before are skipped, so a second import adds nothing. */
export async function runImport(rows: ImportRow[]): Promise<Result & { added?: number; skipped?: number }> {
  try {
    const r = await commitImport(clean(rows));
    refresh();
    return { ok: true, message: r.added ? `Added ${r.added} ${r.added === 1 ? "row" : "rows"}${r.skipped ? `, skipped ${r.skipped} already imported or invalid` : ""}.` : "Nothing new to add. Everything in the file was imported before.", added: r.added, skipped: r.skipped };
  } catch (e) {
    console.error("[import]", e);
    return { ok: false, message: "Couldn't import the file." };
  }
}
