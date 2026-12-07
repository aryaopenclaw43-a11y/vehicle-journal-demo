"use server";

import { revalidatePath } from "next/cache";

import { write } from "@/server/db";
import { handledOutages } from "@/server/outage";

/** "Nothing to add": remembers that this outage was looked at. Only a list of outage ids in the existing settings table. */
export async function dismissOutage(id: string): Promise<{ ok: boolean; message: string }> {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(id)) return { ok: false, message: "Unknown outage." };
  try {
    const set = await handledOutages();
    set.add(id);
    const keep = [...set].sort().slice(-200);
    await write(
      `insert into journal.settings (key, value) values ('outage_handled', $1::jsonb)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [JSON.stringify(keep)],
    );
    revalidatePath("/", "layout");
    return { ok: true, message: "ok" };
  } catch (e) {
    console.error("[outage]", e);
    return { ok: false, message: "Couldn't save." };
  }
}
