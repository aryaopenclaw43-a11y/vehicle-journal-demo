"use server";

import { revalidatePath } from "next/cache";
import { write } from "@/server/db";
import { getRouteLibrary } from "@/server/route-library";

export async function renameRoute(_: string, form: FormData) {
  const id = Number(form.get("id"));
  const name = String(form.get("name") ?? "").trim();
  if (!Number.isInteger(id) || id <= 0 || !name || name.length > 100) return "Enter a name of up to 100 characters.";
  try {
    if (!(await getRouteLibrary()).some((r) => r.id === id)) return "This route is no longer available.";
    await write(`insert into journal.routes(id, name) values ($1, $2)
      on conflict (id) do update set name = excluded.name, deleted_at = null`, [id, name]);
  } catch {
    return "The name couldn't be saved.";
  }
  revalidatePath("/drives/routes");
  revalidatePath(`/drives/routes/${id}`);
  return "Name saved.";
}
