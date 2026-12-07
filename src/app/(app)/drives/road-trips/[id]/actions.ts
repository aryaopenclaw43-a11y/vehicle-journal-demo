"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { TripEdit } from "@/lib/road-trips";
import { saveRoadTripEdit } from "@/server/road-trips";

export async function editRoadTrip(_: string, form: FormData) {
  const id = Number(form.get("id"));
  const revision = Number(form.get("revision"));
  const type = form.get("operation");
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(revision) || revision < 0) return "Reload this debrief and try again.";
  let edit: TripEdit;
  if (type === "rename") {
    const name = String(form.get("name") ?? "").trim();
    if (!name || name.length > 100) return "Enter a trip name of up to 100 characters.";
    edit = { type, name };
  } else if (type === "split" || type === "merge") {
    const at = Number(form.get("at"));
    if (!Number.isSafeInteger(at) || at <= 0) return "Choose a drive or trip first.";
    edit = { type, at };
  } else {
    return "Choose a trip edit first.";
  }

  let updated: number | null;
  try {
    updated = await saveRoadTripEdit(id, revision, edit);
  } catch {
    return "The edit could not be saved.";
  }
  if (updated == null) return "The trip changed. Reload this page before editing again.";
  revalidatePath("/drives/road-trips");
  revalidatePath("/drives/firsts");
  redirect(`/drives/road-trips/${updated}`);
}
