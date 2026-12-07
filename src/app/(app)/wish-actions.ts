"use server";

import { revalidatePath } from "next/cache";

import { write } from "@/server/db";
import { mirrorWishes } from "@/server/wishes";
import { NEWEST_ID } from "@/lib/whats-new";

type Result = { ok: boolean; message: string };

/** "Jot an idea": one text box, saved with the page it was written on and the date. It is the backlog the next work order is written from. */
export async function addWish(body: string, page: string): Promise<Result> {
  const text = body.trim().slice(0, 1000);
  if (!text) return { ok: false, message: "Write the idea first." };
  const p = /^\/[A-Za-z0-9/_\-?=&.]{0,120}$/.test(page) ? page : null;
  try {
    await write("insert into journal.wishes (body, page) values ($1, $2)", [text, p]);
    await mirrorWishes();
    revalidatePath("/settings/wishes");
    return { ok: true, message: "Saved to your wish list" };
  } catch (e) {
    console.error("[wish]", e);
    return { ok: false, message: "Couldn't save it." };
  }
}

export async function setWishStatus(id: number, status: string): Promise<Result> {
  if (!["open", "work_order", "done"].includes(status)) return { ok: false, message: "Unknown status." };
  try {
    await write("update journal.wishes set status = $2 where id = $1 and deleted_at is null", [id, status]);
    await mirrorWishes();
    revalidatePath("/settings/wishes");
    return { ok: true, message: "Saved" };
  } catch (e) {
    console.error("[wish status]", e);
    return { ok: false, message: "Couldn't save." };
  }
}

export async function deleteWish(id: number): Promise<Result> {
  try {
    await write("update journal.wishes set deleted_at = now() where id = $1", [id]);
    await mirrorWishes();
    revalidatePath("/settings/wishes");
    return { ok: true, message: "Removed" };
  } catch (e) {
    console.error("[wish delete]", e);
    return { ok: false, message: "Couldn't remove it." };
  }
}

/** Opening What's new clears the dot on the sidebar logo until the next entry is added. */
export async function markWhatsNewSeen(): Promise<Result> {
  try {
    await write(
      `insert into journal.settings (key, value) values ('whats_new_seen', $1::jsonb)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [JSON.stringify(NEWEST_ID)],
    );
    revalidatePath("/", "layout");
    return { ok: true, message: "ok" };
  } catch (e) {
    console.error("[whats new]", e);
    return { ok: false, message: "Couldn't save." };
  }
}
