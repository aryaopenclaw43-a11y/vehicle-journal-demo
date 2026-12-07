"use server";

import { isEntryKind, type EntryDraft } from "@/lib/entry-confidence";
import { checkEntry, daysWithEarnings, entryHistory, lastEntries } from "@/server/entries";

export async function loadEntryContext(kind: EntryDraft["kind"], key?: number) {
  if (!isEntryKind(kind)) throw new Error("Unknown entry kind");
  const [recent, days, history] = await Promise.all([
    lastEntries(kind, 5),
    kind === "earnings" ? daysWithEarnings(14) : [],
    Number.isSafeInteger(key) && key != null && key > 0 ? entryHistory(kind, key) : null,
  ]);
  return { recent, days, history };
}

export async function previewEntry(draft: EntryDraft) {
  if (!isEntryKind(draft.kind)) throw new Error("Unknown entry kind");
  const amount = draft.amount != null && Number.isFinite(draft.amount) && draft.amount >= 0 ? draft.amount : null;
  return checkEntry({ ...draft, amount });
}
