import "server-only";

import { cookies } from "next/headers";

import { flagsForSlots, slotRange } from "@/lib/bookmark-flags";

import { read } from "./db";

/** Flag text for each chart slot (or undefined). Nothing in Demo, and a failed read just means no flags. */
export async function slotFlags(slots: { day: string; span: number }[]): Promise<(string | undefined)[]> {
  const range = slotRange(slots);
  if (!range || (await cookies()).get("demo")?.value === "1") return slots.map(() => undefined);
  const notes = await getBookmarkNotes(range.from, range.to).catch(() => new Map<string, string[]>());
  return flagsForSlots(slots, notes);
}

/** Notes of the live (not deleted) time bookmarks between two days, grouped by day. */
export async function getBookmarkNotes(from: string, to: string): Promise<Map<string, string[]>> {
  const rows = await read<{ day: string; note: string }>(
    "select day::text, note from journal.bookmarks where deleted_at is null and day between $1::date and $2::date order by day, seconds, id",
    [from, to],
  );
  const notes = new Map<string, string[]>();
  for (const { day, note } of rows) notes.set(day, [...(notes.get(day) ?? []), note]);
  return notes;
}
