"use server";

import { revalidatePath } from "next/cache";
import { type EntryKind, isEntryKind } from "@/lib/entry-confidence";
import { MAX_BULK, selectableKind } from "@/lib/bulk-select";
import { deleteLedgerRow, deleteLedgerRows, keepLedgerPair } from "@/server/entries";

export async function keepBoth(kind: string, key: string, other: string) {
  if (!isEntryKind(kind)) return { ok: false, message: "Unknown entry type." };
  try {
    if (!(await keepLedgerPair(kind, key, other))) return { ok: false, message: "This pair no longer matches." };
    revalidatePath("/money/entries");
    return { ok: true, message: "Kept both entries." };
  } catch (error) {
    console.error("[ledger keep both]", error);
    return { ok: false, message: "Couldn't keep that choice." };
  }
}

export async function deleteFromLedger(kind: string, key: string) {
  if (!isEntryKind(kind)) return { ok: false, message: "Unknown entry type." };
  try {
    const undoId = await deleteLedgerRow(kind, key);
    if (!undoId) return { ok: false, message: "This entry is no longer in the Ledger." };
    revalidatePath("/", "layout");
    return { ok: true, message: "Entry removed.", undoId };
  } catch (error) {
    console.error("[ledger remove]", error);
    return { ok: false, message: "Couldn't remove this entry." };
  }
}

/** Select many: removes up to twenty earnings or expense entries at once, with one Undo for all of them. */
export async function deleteManyFromLedger(items: { kind: string; key: string }[]) {
  const picked = items.filter((item) => isEntryKind(item.kind) && selectableKind(item.kind) && /^\d+$/.test(item.key));
  if (!picked.length) return { ok: false, message: "Pick at least one earnings or expense entry." };
  if (picked.length > MAX_BULK) return { ok: false, message: `Pick ${MAX_BULK} entries or fewer at a time.` };
  try {
    const result = await deleteLedgerRows(picked as { kind: EntryKind; key: string }[]);
    if (!result) return { ok: false, message: "Those entries are no longer in the Ledger." };
    revalidatePath("/", "layout");
    return { ok: true, message: `${result.removed} ${result.removed === 1 ? "entry" : "entries"} removed.`, undoId: result.undoId };
  } catch (error) {
    console.error("[ledger remove many]", error);
    return { ok: false, message: "Couldn't remove those entries." };
  }
}
