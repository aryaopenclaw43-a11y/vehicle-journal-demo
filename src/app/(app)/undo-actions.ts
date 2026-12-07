"use server";

import { revalidatePath } from "next/cache";

import { undoChanges } from "@/server/undo";

/** S3: put back what the last edit or delete changed. */
export async function undoLast(token: string): Promise<{ ok: boolean; message: string }> {
  try {
    const n = await undoChanges(token);
    if (!n) return { ok: false, message: "Too late to undo that." };
    revalidatePath("/", "layout");
    return { ok: true, message: "Undone." };
  } catch {
    console.error("[undo] Restore failed");
    return { ok: false, message: "Couldn't undo that." };
  }
}

export async function undoEntryReceipt(token: string) {
  try {
    if (!(await undoChanges(token, true))) return { ok: false, message: "This entry can no longer be undone." };
    revalidatePath("/", "layout");
    return { ok: true, message: "Undone." };
  } catch {
    console.error("[entry undo] Restore failed");
    return { ok: false, message: "Couldn't undo that entry." };
  }
}
