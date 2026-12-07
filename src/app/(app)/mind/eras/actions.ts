"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { validDay } from "@/lib/timeline";
import { write } from "@/server/db";
import { getEraTimeline } from "@/server/eras";
import { today } from "@/server/journal-data";

export async function saveEra(_: string, form: FormData) {
  const rawId = String(form.get("id") ?? "");
  const day = String(form.get("day") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const color = Number(form.get("color"));
  const remove = form.get("intent") === "remove";
  if (!validDay(day) || day > today() || !name || name.length > 100 || !Number.isInteger(color) || color < 0 || color > 4) return "Enter an era name and a valid date.";
  try {
    if (rawId && !(await getEraTimeline()).eras.some((era) => era.id === rawId)) return "That era is no longer available.";
    if (remove && !rawId) return "Choose an existing era.";
    await write(`insert into journal.eras(id, day, name, color, deleted_at) values ($1,$2,$3,$4,case when $5::boolean then now() end)
      on conflict (id) do update set day = excluded.day, name = excluded.name, color = excluded.color, deleted_at = excluded.deleted_at`,
      [rawId || randomUUID(), day, name, color, remove]);
    revalidatePath("/mind/eras");
    return remove ? "Era removed." : "Era saved.";
  } catch {
    return "The change couldn’t be saved.";
  }
}
