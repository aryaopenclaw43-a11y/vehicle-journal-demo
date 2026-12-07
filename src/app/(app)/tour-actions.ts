"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { write } from "@/server/db";

/** U2: remember in a setting (not only the browser) whether the first-time tour has been seen. */
export async function setTourSeen(seen: boolean): Promise<void> {
  await write(
    `insert into journal.settings (key, value) values ('tour_seen', $1::jsonb)
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [JSON.stringify(seen)],
  );
  // This is not a change to undo: drop the undo hint that the write may have left.
  try {
    (await cookies()).delete("undo");
  } catch {
    /* no request */
  }
  revalidatePath("/", "layout");
}
