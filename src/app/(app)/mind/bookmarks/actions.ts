"use server";

import { revalidatePath } from "next/cache";
import { validDay } from "@/lib/timeline";
import { write } from "@/server/db";
import { today } from "@/server/journal-data";

export async function saveBookmark(_: string, form: FormData) {
  const day = String(form.get("day") ?? "");
  const time = String(form.get("time") ?? "");
  const note = String(form.get("note") ?? "").trim();
  if (!validDay(day) || day > today() || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time) || !note || note.length > 200) {
    return "Choose a recorded date or today, a time, and a note of up to 200 characters.";
  }
  const [h, m, s = 0] = time.split(":").map(Number);
  try {
    await write("insert into journal.bookmarks(day, seconds, note) values ($1, $2, $3)", [day, h * 3600 + m * 60 + s, note]);
  } catch {
    return "The bookmark couldn't be saved.";
  }
  revalidatePath("/mind/bookmarks");
  return "Bookmark saved.";
}

export async function removeBookmark(_: string, form: FormData) {
  const id = Number(form.get("id"));
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return "Invalid bookmark.";
  try {
    await write("update journal.bookmarks set deleted_at = now() where id = $1 and deleted_at is null", [id]);
  } catch {
    return "The bookmark couldn't be removed.";
  }
  revalidatePath("/mind/bookmarks");
  return "Bookmark removed.";
}
